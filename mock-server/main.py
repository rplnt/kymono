import argparse
import email
import email.policy
import json
import random
import re
from collections.abc import Callable
from datetime import datetime
from pathlib import Path
from urllib.parse import parse_qs

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import (
    HTMLResponse,
    JSONResponse,
    PlainTextResponse,
    RedirectResponse,
    Response,
)

app = FastAPI()

# Allow CORS for local development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Directory containing HTML files
HTML_DIR = Path(__file__).parent / "html"

# Proxy configuration (set at startup)
PROXY_MODE = False
PROXY_HOST = ""
PROXY_PHPSESSID = ""


def configure_proxy(host: str, phpsessid: str) -> None:
    """Configure proxy mode settings."""
    global PROXY_MODE, PROXY_HOST, PROXY_PHPSESSID
    PROXY_MODE = True
    PROXY_HOST = host.rstrip("/")
    PROXY_PHPSESSID = phpsessid


def form_fields(body: bytes, content_type: str) -> dict[str, str]:
    """Parse a form body (multipart or urlencoded) into its fields."""
    if content_type.lower().startswith("multipart/form-data"):
        message = email.message_from_bytes(
            b"Content-Type: " + content_type.encode() + b"\r\n\r\n" + body,
            policy=email.policy.HTTP,
        )
        fields: dict[str, str] = {}
        for part in message.iter_parts():
            name = part.get_param("name", header="content-disposition")
            if isinstance(name, str):
                fields[name] = (part.get_payload(decode=True) or b"").decode("utf-8", "replace")
        return fields
    return {
        name: values[0]
        for name, values in parse_qs(body.decode("utf-8", "replace"), keep_blank_values=True).items()
    }


# Mock mode: what was configured since the server started, per node id. Saved pages
# are served with these applied, so that reading a node back shows the change.
CONFIGURED: dict[str, dict[str, str]] = {}

NODE_TEMPLATE = "9300812"
CONFIGURE_TEMPLATE = "9352953"
REPLIES_TEMPLATE = "9302167"
REPLIES_JSON = re.compile(r'<script[^>]*id="kymono\.replies"[^>]*>([\s\S]*?)</script>', re.IGNORECASE)

CONFIGURE_EVENTS = {
    # event: (form field, node field)
    "configure_node_name": ("node_name", "node_name"),
    "configure_content": ("node_content", "node_content"),
    "set_parent": ("new_parent", "node_parent"),
}

SITE = "https://kyberia.sk"

# Mock mode: the signed-in user, as kymono-app/public/index.html has it
MOCK_USER = "1203863"

# How the saved pages name users, by their id
USER_ID = re.compile(r'"(?:userId|node_creator|mail_from|mail_to)":\s*"?(\d+)')


def mock_users() -> set[str]:
    """The signed-in user and everybody in the saved lists (people, replies, K, mail...)."""
    users = {MOCK_USER}
    for file_path in (HTML_DIR / "base").glob("*.html"):
        users.update(USER_ID.findall(file_path.read_text(encoding="utf-8")))
    return users


PLACEHOLDER_IMAGE = """<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50">
<rect width="50" height="50" fill="#333"/>
<path d="M15 15l20 20M35 15l-20 20" stroke="#777" stroke-width="3"/>
</svg>"""


def user_image(user_id: str) -> str:
    """A picture for a user, in a color of their own. It is filled to the edges, so that how
    the app crops and rounds it can be seen."""
    hue = int(user_id) * 137 % 360
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50">
<rect width="50" height="50" fill="hsl({hue}, 60%, 40%)"/>
<g fill="hsl({hue}, 70%, 80%)"><circle cx="25" cy="19" r="9"/><path d="M7 50a18 18 0 0 1 36 0z"/></g>
</svg>"""


MAIL_NODE = "24"
MAIL_TEMPLATE = "9301411"

# Mock mode: whether the mail node was shown since the server started. The real server
# marks all mail to the user read then, and resets the count of new mail.
MAIL_READ = False

MAIL_JSON = re.compile(r'(<script[^>]*id="kymono\.mail"[^>]*>)([\s\S]*?)(</script>)', re.IGNORECASE)


def with_mail_read(html: str) -> str:
    """The saved mail page with the mail addressed to the user marked read."""

    def patch(match: re.Match[str]) -> str:
        mails = json.loads(match.group(2))
        # The page does not say whose mail it is: it is whoever is on every message
        parties = [{mail["mail_from"], mail["mail_to"]} for mail in mails]
        owners = set.intersection(*parties) if parties else set()
        for mail in mails:
            if len(owners) != 1 or mail["mail_to"] in owners:
                mail["mail_read"] = "yes"
        payload = json.dumps(mails, ensure_ascii=False).replace("</", "<\\/")
        return f"{match.group(1)}\n{payload}\n{match.group(3)}"

    return MAIL_JSON.sub(patch, html)


NODE_JSON = re.compile(
    r'(<script[^>]*id="kymono\.(?:node|configure)"[^>]*>)([\s\S]*?)(</script>)', re.IGNORECASE
)


def rewrite_node_json(html: str, change: Callable[[dict], None]) -> str:
    """Apply a change to the payload a saved node page carries."""

    def patch(match: re.Match[str]) -> str:
        data = json.loads(match.group(2))
        change(data)
        # PHP escapes "/" too, which keeps a payload from closing the script tag early
        payload = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
        return f"{match.group(1)}\n{payload}\n{match.group(3)}"

    return NODE_JSON.sub(patch, html)


def saved_role(node_id: str) -> dict[str, str]:
    """The role the saved configure page of a node gives the user, if there is one.

    Applied to every page of the node, so that the node page offers the configuration
    its configure page allows.
    """
    file_path = HTML_DIR / "nodes" / node_id / f"{CONFIGURE_TEMPLATE}.html"
    if not file_path.exists():
        return {}
    match = NODE_JSON.search(file_path.read_text(encoding="utf-8"))
    role = json.loads(match.group(2))["node"].get("node_permission") if match else None
    return {"node_permission": role} if role else {}


def with_configuration(node_id: str, html: str) -> str:
    """Apply what was configured in this run to the node of a saved page."""
    changes = {**saved_role(node_id), **CONFIGURED.get(node_id, {})}
    if not changes:
        return html

    return rewrite_node_json(html, lambda data: data["node"].update(changes))


# Page sizes: small, so that the saved pages run to a few pages
NODE_LISTING_AMOUNT = 30
MAIL_LISTING_AMOUNT = 8


def asked_offset(fields: dict[str, str]) -> int:
    """Where the page a form asks for starts."""
    raw = fields.get("get_children_offset", "")
    return int(raw) if raw.isdigit() else 0


def children_page(html: str, fields: dict[str, str]) -> str:
    """A saved node page with one page of the children it has, by NODE_LISTING_AMOUNT.

    As on the real server, a child whose parent is on another page is marked as an orphan, and
    since showing the node is a visit, by a page after the first one the last visit is now.
    """
    offset = asked_offset(fields)

    def cut(data: dict) -> None:
        children = (data.get("children") or [])[offset : offset + NODE_LISTING_AMOUNT]
        ids = {data["node"]["node_id"], *(child["node_id"] for child in children)}
        data["children"] = [
            child if child["node_parent"] in ids else {**child, "orphan": 1} for child in children
        ] or None
        data["listing_amount"] = NODE_LISTING_AMOUNT
        data["offset"] = offset
        if offset:
            data["node"]["last_visit"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    print(f"MOCK: children from {offset}")
    return rewrite_node_json(html, cut)


def mail_page(html: str, fields: dict[str, str]) -> str:
    """The saved mail page with one page of its mail, by MAIL_LISTING_AMOUNT: of all of it, or
    (filter_by, mail_both) of that exchanged with the user whose login is in mail_to."""
    match = MAIL_JSON.search(html)
    if not match:
        return html
    mails = json.loads(match.group(2)) or []
    login = fields.get("mail_to", "").lower()
    if fields.get("template_event") == "filter_by" and fields.get("search_type") == "mail_both" and login:
        mails = [m for m in mails if login in (m["mail_from_name"].lower(), m["mail_to_name"].lower())]
    # Newest first, as the real server lists it; the saved mail is not all in that order
    mails.sort(key=lambda mail: mail["mail_timestamp"], reverse=True)
    offset = asked_offset(fields)
    page = mails[offset : offset + MAIL_LISTING_AMOUNT]
    print(f"MOCK MAIL: {login or 'all'} from {offset} -> {len(page)} of {len(mails)}")
    scripts = json_script("kymono.mail", page or None) + json_script(
        "kymono.mailPage", {"listing_amount": MAIL_LISTING_AMOUNT, "offset": offset}
    )
    return html[: match.start()] + scripts + html[match.end() :]


def filtered(html: str, search_type: str, search: str) -> str:
    """A saved node page with only the children the site's own filter would keep.

    One needle, looked for in one place: the title and the content (or one of them) of a
    child, or the login of its author, which has to be given in full.
    """
    needle = search.lower()

    def text(child: dict, field: str) -> str:
        return str(child.get(field) or "").lower()

    def keep(child: dict) -> bool:
        if search_type == "user":
            return text(child, "login") == needle
        if search_type == "title":
            return needle in text(child, "node_name")
        if search_type == "content":
            return needle in text(child, "node_content")
        return needle in text(child, "node_name") or needle in text(child, "node_content")

    def keep_matches(data: dict) -> None:
        data["children"] = [child for child in data.get("children") or [] if keep(child)]

    return rewrite_node_json(html, keep_matches)


K_TEMPLATE = "9353808"
# The site's K page: there the K template lists site-wide K, anywhere else the node's own
K_NODE = "15"
# Page size of K: small, so that the saved list runs to a few pages
K_LISTING_AMOUNT = 5
# The saved K list: the page of the template the K page was served by before
K_SAVED = HTML_DIR / "base" / "9301229.html"
K_JSON = re.compile(r'<script[^>]*id="kymono\.k"[^>]*>([\s\S]*?)</script>', re.IGNORECASE)


def json_script(script_id: str, payload: object) -> str:
    """A payload the way the templates embed it."""
    # PHP escapes "/" too, which keeps a payload from closing the script tag early
    data = json.dumps(payload, ensure_ascii=False).replace("</", "<\\/")
    return f'<script type="application/json" id="{script_id}">\n{data}\n</script>\n'


def with_reply_times(html: str, request: Request) -> str:
    """What the node template adds to a page asked for with ?replies=1: when the saved replies were made."""
    if not request.query_params.get("replies"):
        return html
    saved = HTML_DIR / "base" / f"{REPLIES_TEMPLATE}.html"
    match = REPLIES_JSON.search(saved.read_text(encoding="utf-8")) if saved.exists() else None
    replies = (json.loads(match.group(1)) or []) if match else []
    return html + json_script("kymono.replyTimes", [reply.get("node_created") for reply in replies])


def asked_path(path: str, request: Request) -> str:
    """The path with what followed its "?", for the proxy to pass on."""
    return f"{path}?{request.url.query}" if request.url.query else path


def saved_k_items() -> list[dict]:
    """The K items of the saved K page, or none without one."""
    if not K_SAVED.exists():
        return []
    match = K_JSON.search(K_SAVED.read_text(encoding="utf-8"))
    return (json.loads(match.group(1)) or []) if match else []


def saved_node(node_id: str) -> dict | None:
    """The node of its saved node page, as configured in this run."""
    file_path = HTML_DIR / "nodes" / node_id / "9300812.html"
    if not file_path.exists():
        return None
    match = NODE_JSON.search(with_configuration(node_id, file_path.read_text(encoding="utf-8")))
    return json.loads(match.group(2))["node"] if match else None


def k_page(node_id: str, fields: dict[str, str]) -> Response:
    """What the K template answers: a saved page of it if there is one, otherwise made from
    the saved K list, a page of it by K_LISTING_AMOUNT from get_children_offset. On the K node
    that is of the whole list. On another node it is of the asked-for K (k_type), with stand-ins
    for my_K (every third item) and given_K (every fourth, from the second, marked given).
    """
    saved = HTML_DIR / "nodes" / node_id / f"{K_TEMPLATE}.html"
    if saved.exists():
        return HTMLResponse(content=saved.read_text(encoding="utf-8"))

    items = saved_k_items()
    if node_id == K_NODE:
        node = {"node_id": K_NODE, "node_name": "K", "node_parent": "0", "node_creator": "0"}
        k_type, listed = "", items
    else:
        node = saved_node(node_id)
        if node is None:
            raise HTTPException(status_code=404, detail=f"Node {node_id} not found")
        k_type = fields.get("k_type", "")
        if k_type not in ("my_k", "given_k"):
            k_type = ""
        lists = {
            "": items,
            "my_k": items[::3],
            "given_k": [{**item, "given_k": "yes"} for item in items[1::4]],
        }
        listed = lists[k_type]
    offset = asked_offset(fields)
    listed = listed[offset : offset + K_LISTING_AMOUNT]

    print(f"MOCK K: /id/{node_id} k_type={k_type or 'k'} offset={offset} -> {len(listed)} items")
    meta = {
        "node": node,
        "nodeImageUrl": "",
        "creatorImageUrl": "",
        "kType": k_type,
        "listing_amount": K_LISTING_AMOUNT,
        "offset": offset,
    }
    # The template prints an empty list as null, as json_encode does with what get_k leaves
    body = (
        json_script("kymono.k", listed or None)
        + json_script("kymono.kNode", meta)
        + json_script("kymono.anticsrf", "mock-anticsrf")
    )
    return HTMLResponse(content=f"<html><body>\n{body}</body></html>")


SEARCH_TEMPLATE = "9353972"
# The site's search node: the search template is used on it
SEARCH_NODE = "25"
# Results of one search: small, so that a search fills a page and says so
SEARCH_LISTING_AMOUNT = 10
SEARCH_FIELDS = (
    "node_id",
    "node_name",
    "node_content",
    "node_creator",
    "node_created",
    "node_updated",
    "node_children_count",
    "k",
    "nl2br",
)


def searchable() -> list[dict]:
    """What a search looks through: the saved K list, and the saved nodes with their children,
    each once, as rows of the site's search (node fields and the creator's name only)."""
    rows: dict[str, dict] = {}

    def add(raw: dict, creator_name: str | None) -> None:
        if raw.get("node_id") and raw["node_id"] not in rows:
            row = {field: raw.get(field) for field in SEARCH_FIELDS}
            rows[raw["node_id"]] = {**row, "node_creator_name": creator_name or ""}

    for item in saved_k_items():
        add(item, item.get("creator"))
    for file_path in sorted((HTML_DIR / "nodes").glob("*/9300812.html")):
        match = NODE_JSON.search(file_path.read_text(encoding="utf-8"))
        if not match:
            continue
        data = json.loads(match.group(2))
        add(data["node"], data["node"].get("node_creator_name") or data["node"].get("owner"))
        for child in data.get("children") or []:
            add(child, child.get("login"))
    return list(rows.values())


def search_page(fields: dict[str, str]) -> Response:
    """What the search template answers: one page of what has every word searched for in its
    title or content, by order_by (K and created; default and views as found), or null for
    none and for less than 2 characters."""
    query = fields.get("search", "")
    order = fields.get("order_by", "")
    offset = asked_offset(fields)
    results: list[dict] | None = None
    if len(re.sub(r"\s", "", query)) >= 2:
        words = query.lower().split()
        found = [
            row
            for row in searchable()
            if all(w in f"{row['node_name']}\n{row['node_content']}".lower() for w in words)
        ]
        if order == "k":
            found.sort(key=lambda row: int(row.get("k") or 0), reverse=True)
        elif order == "node_created":
            found.sort(key=lambda row: row.get("node_created") or "", reverse=True)
        results = found[offset : offset + SEARCH_LISTING_AMOUNT] or None
    print(f"MOCK SEARCH: {query!r} order_by={order} from {offset} -> {len(results or [])} results")
    body = json_script(
        "kymono.search",
        {"listing_amount": SEARCH_LISTING_AMOUNT, "offset": offset, "results": results},
    )
    return HTMLResponse(content=f"<html><body>\n{body}</body></html>")


# How long the proxy waits for the target, in seconds. httpx gives up after 5 unless told
# otherwise, which a filter over a long thread can take longer than.
PROXY_TIMEOUT_S = 10.0

async def proxy_post(path: str, body: bytes, content_type: str) -> Response:
    """Forward POST request to the proxy target.

    Redirects are passed back instead of followed: the server answers a successful
    write with a redirect, and the app tells success from failure by that.
    """
    url = f"{PROXY_HOST}{path}"
    cookies = {"PHPSESSID": PROXY_PHPSESSID}
    headers = {"content-type": content_type}

    async with httpx.AsyncClient(timeout=PROXY_TIMEOUT_S) as client:
        response = await client.post(
            url, content=body, headers=headers, cookies=cookies, follow_redirects=False
        )
        print(f"PROXY POST: {path} -> {response.status_code} ({len(response.content)} bytes)")
        out_headers = {"content-type": response.headers.get("content-type", "text/html")}
        if "location" in response.headers:
            out_headers["location"] = response.headers["location"]
        return Response(
            content=response.content,
            status_code=response.status_code,
            headers=out_headers,
        )


async def proxy_request(path: str) -> Response:
    """Forward request to the proxy target."""
    url = f"{PROXY_HOST}{path}"
    cookies = {"PHPSESSID": PROXY_PHPSESSID}

    async with httpx.AsyncClient(timeout=PROXY_TIMEOUT_S) as client:
        response = await client.get(url, cookies=cookies, follow_redirects=True)
        print(f"PROXY: {path} -> {response.status_code} ({len(response.content)} bytes)")
        return Response(
            content=response.content,
            status_code=response.status_code,
            headers={"content-type": response.headers.get("content-type", "text/html")},
        )


@app.get("/id/9301167/{template_id}")
async def get_base_template(template_id: str, request: Request) -> Response:
    """Serve HTML for base path (bookmarks, MPN)."""
    if PROXY_MODE:
        return await proxy_request(f"/id/9301167/{template_id}")

    file_path = HTML_DIR / "base" / f"{template_id}.html"

    if not file_path.exists():
        raise HTTPException(status_code=404, detail=f"Template {template_id} not found")

    html = file_path.read_text(encoding="utf-8")
    if template_id == MAIL_TEMPLATE:
        html = mail_page(with_mail_read(html) if MAIL_READ else html, {})
    return HTMLResponse(content=html)


@app.post("/id/9301167/{template_id}")
async def post_base_template(template_id: str, request: Request) -> Response:
    """Handle POST to base path (e.g. last-k interval changes)."""
    if PROXY_MODE:
        body = await request.body()
        content_type = request.headers.get("content-type", "")
        return await proxy_post(f"/id/9301167/{template_id}", body, content_type)

    # In mock mode, return the same HTML as GET
    file_path = HTML_DIR / "base" / f"{template_id}.html"
    if not file_path.exists():
        raise HTTPException(status_code=404, detail=f"Template {template_id} not found")

    html = file_path.read_text(encoding="utf-8")
    if template_id == MAIL_TEMPLATE:
        fields = form_fields(await request.body(), request.headers.get("content-type", ""))
        return HTMLResponse(content=mail_page(with_mail_read(html) if MAIL_READ else html, fields))

    print(f"MOCK POST: /id/9301167/{template_id}")
    return HTMLResponse(content=html)


@app.get("/id/{node_id}/{template_id}")
async def get_node_template(node_id: str, template_id: str, request: Request) -> Response:
    """Serve HTML for node with specific template."""
    global MAIL_READ
    if PROXY_MODE:
        return await proxy_request(asked_path(f"/id/{node_id}/{template_id}", request))

    if template_id == K_TEMPLATE:
        return k_page(node_id, {})

    # The mail node shown through the app's mail template: the same mail, now read
    if node_id == MAIL_NODE and template_id == MAIL_TEMPLATE:
        mail_path = HTML_DIR / "base" / f"{template_id}.html"
        if not mail_path.exists():
            raise HTTPException(status_code=404, detail=f"Template {template_id} not found")
        MAIL_READ = True
        print("MOCK: /id/24 shown (mail marked read)")
        html = with_mail_read(mail_path.read_text(encoding="utf-8"))
        return HTMLResponse(content=mail_page(html, {}))

    file_path = HTML_DIR / "nodes" / node_id / f"{template_id}.html"

    if not file_path.exists():
        raise HTTPException(status_code=404, detail=f"Node {node_id} template {template_id} not found")

    html = with_configuration(node_id, file_path.read_text(encoding="utf-8"))
    if template_id == NODE_TEMPLATE:
        html = with_reply_times(children_page(html, {}), request)
    return HTMLResponse(content=html)


@app.post("/id/{node_id}/{template_id}")
async def post_node_with_template(node_id: str, template_id: str, request: Request) -> Response:
    """Handle POST to node with template ID."""
    if PROXY_MODE:
        body = await request.body()
        content_type = request.headers.get("content-type", "")
        return await proxy_post(asked_path(f"/id/{node_id}/{template_id}", request), body, content_type)

    fields = form_fields(await request.body(), request.headers.get("content-type", ""))

    if template_id == K_TEMPLATE:
        return k_page(node_id, fields)

    if node_id == SEARCH_NODE and template_id == SEARCH_TEMPLATE:
        return search_page(fields)

    # The filter of a node's children: its saved page, with the children that match
    if fields.get("template_event") == "filter_by":
        file_path = HTML_DIR / "nodes" / node_id / f"{template_id}.html"
        if not file_path.exists():
            raise HTTPException(status_code=404, detail=f"Node {node_id} template {template_id} not found")
        search_type = fields.get("search_type", "title_content")
        search = fields.get("node_content", "")
        print(f"MOCK POST: /id/{node_id}/{template_id} (filter_by {search_type}: {search!r})")
        page = with_configuration(node_id, file_path.read_text(encoding="utf-8"))
        page = children_page(filtered(page, search_type, search), fields)
        return HTMLResponse(content=with_reply_times(page, request))

    # Another page of a node's children
    if template_id == NODE_TEMPLATE and "get_children_offset" in fields:
        file_path = HTML_DIR / "nodes" / node_id / f"{template_id}.html"
        if not file_path.exists():
            raise HTTPException(status_code=404, detail=f"Node {node_id} template {template_id} not found")
        page = with_configuration(node_id, file_path.read_text(encoding="utf-8"))
        return HTMLResponse(content=with_reply_times(children_page(page, fields), request))

    print(f"MOCK POST: /id/{node_id}/{template_id}")
    return JSONResponse({"status": "ok"})


@app.post("/id/{node_id}/")
@app.post("/id/{node_id}")
async def post_node(node_id: str, request: Request) -> Response:
    """Handle POST to node (comment submission, mail send)."""
    if PROXY_MODE:
        body = await request.body()
        content_type = request.headers.get("content-type", "")
        return await proxy_post(f"/id/{node_id}", body, content_type)

    fields = form_fields(await request.body(), request.headers.get("content-type", ""))
    event = fields.get("event")

    # Node configuration: kept in memory, answered with a redirect like the real server
    if event in CONFIGURE_EVENTS:
        form_field, node_field = CONFIGURE_EVENTS[event]
        CONFIGURED.setdefault(node_id, {})[node_field] = fields.get(form_field, "")
        print(f"MOCK POST: /id/{node_id} ({event})")
        return Response(status_code=302, headers={"Location": f"/id/{node_id}"})

    # Mail send (node 24)
    if node_id == "24" and event == "send":
        print("MOCK POST: /id/24 (send mail)")
        return Response(status_code=302, headers={"Location": "/id/24"})

    if event == "K":
        print(f"MOCK POST: /id/{node_id} (give K)")
        r = random.random()
        if r < 0.25:
            print("  -> nehul")
            return PlainTextResponse("node uz si Kcko udelil. uz to nehul")
        if r < 0.5:
            print("  -> neda sa (not logged in)")
            return PlainTextResponse("na vykonanie tohto skutku musis byt prihlaseny")
        if r < 0.65:
            print("  -> neda sa (no permissions)")
            return PlainTextResponse("you don't have permissions for viewing this data node")
        return PlainTextResponse("ok")

    print(f"MOCK POST: /id/{node_id} (event: {event})")
    return JSONResponse({"status": "ok"})


@app.get("/ajax/check_new_mail.php")
async def check_new_mail(request: Request) -> Response:
    """Return random new mail count, none once the mail was read (mock), or proxy to real server."""
    if PROXY_MODE:
        return await proxy_request("/ajax/check_new_mail.php")

    count = 0 if MAIL_READ else random.randint(0, 5)
    print(f"MOCK check_new_mail: {count}")
    return PlainTextResponse(str(count))


@app.get("/images/nodes/.gif")
async def get_placeholder_image() -> Response:
    """What the site shows for a node without a picture."""
    if not PROXY_MODE:
        return Response(content=PLACEHOLDER_IMAGE, media_type="image/svg+xml")
    return RedirectResponse(f"{PROXY_HOST or SITE}/images/nodes/.gif")


@app.get("/images/nodes/{first}/{second}/{name}")
async def get_node_image(first: str, second: str, name: str) -> Response:
    """A made-up picture for a mock user; any other is on the real site: the browser is sent there."""
    user_id = name.removesuffix(".gif")
    if not PROXY_MODE and user_id in mock_users():
        return Response(content=user_image(user_id), media_type="image/svg+xml")
    return RedirectResponse(f"{PROXY_HOST or SITE}/images/nodes/{first}/{second}/{name}")


@app.get("/")
async def root():
    """Health check endpoint."""
    return {
        "status": "ok",
        "mode": "proxy" if PROXY_MODE else "mock",
        "proxy_host": PROXY_HOST if PROXY_MODE else None,
        "html_dir": str(HTML_DIR) if not PROXY_MODE else None,
    }


if __name__ == "__main__":
    import uvicorn

    parser = argparse.ArgumentParser(description="Mock/Proxy server for kymono app")
    parser.add_argument(
        "--proxy",
        action="store_true",
        help="Enable proxy mode (forward requests to real server)",
    )
    parser.add_argument(
        "--host",
        type=str,
        default=SITE,
        help="Target host for proxy mode (default: https://kyberia.sk)",
    )
    parser.add_argument(
        "--phpsessid",
        type=str,
        default="",
        help="PHPSESSID cookie value for authentication",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=8099,
        help="Port to run the server on (default: 8099)",
    )

    args = parser.parse_args()

    if args.proxy:
        if not args.phpsessid:
            parser.error("--phpsessid is required when using --proxy mode")
        configure_proxy(args.host, args.phpsessid)
        print(f"Running in PROXY mode -> {args.host}")
    else:
        print(f"Running in MOCK mode (serving from {HTML_DIR})")

    uvicorn.run(app, host="0.0.0.0", port=args.port)
