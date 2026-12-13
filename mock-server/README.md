# KyMoNo mock server

Backend for local development of `../kymono-app` (which expects it on port 8099).

```bash
uv run main.py                                  # mock mode
uv run main.py --proxy --phpsessid <PHPSESSID>  # proxy mode
```

## Mock mode

Serves saved pages from `html/` (not in git):

- `html/base/<template id>.html` for `/id/9301167/<template id>`
- `html/nodes/<node id>/<template id>.html` for `/id/<node id>/<template id>`

A node with a saved configure page (`9352953.html`) gets the `node_permission` of that
page on its other pages too, so the node page links to the configuration.

Node pages and mail come by pages, like on the real server: 30 children or 8 mails at a
time, the first ones by default and others from a POSTed `get_children_offset`. Mail POSTed
for with `template_event=filter_by`, `search_type=mail_both` and a login as `mail_to` is only
that exchanged with that user.

A node page asked for with `?replies=1` also tells when the saved replies were made
(`kymono.replyTimes`), as the node template does for the app's count of new replies.

Filtering a node's comments (`template_event=filter_by`) answers with the node's saved
page, keeping the comments that match: the text in the title or content, or the author's
login in full.

The K template (`/id/<node id>/9353808`) is served from a saved page of it in
`html/nodes/<node id>/` if there is one. Otherwise it is made from the saved K list
(`html/base/9301229.html`, the page of the template the K page used before), 5 items at a
time from `get_children_offset`: all of it on the K node (15), and on a node with a saved
node page the same list, with every third item as its my_K and every fourth (from the second,
marked given) as its given_K.

The search template (POST to `/id/25/9353972`) looks through the saved K list and the saved
node pages with their children: each word of `search` must be in a title or content. It
orders by `order_by` (K and created; default and views leave them as found) and answers with
10 results from `get_children_offset`, so that a search can fill its page; null for none and for less than 2
characters.

Pictures (`/images/nodes/...`) are made up for the signed-in user (`MOCK_USER` in `main.py`, the
same as `kymono.userId` in `../kymono-app/public/index.html`) and for every user in the pages
in `html/base/`, and so is the placeholder (`/images/nodes/.gif`), which the app shows when a
picture does not load. Any other picture redirects to the real site, as all do in proxy mode.

Writes are accepted without being stored, with one exception: configuring a node (title,
content, parent) is kept in memory until the server stops, so that the configuration view
can read its change back, and showing the mail node (`/id/24/<mail template>`, served from
`html/base/`) marks the saved mail read and ends the random count of new mail, as the real
server does for the user's mail. Sending mail answers with a redirect, like the real server
does on success; giving K answers at random with success or one of the server's refusals, so
the error states can be seen.

## Proxy mode

Forwards every request to the real site (`--host`, default `https://kyberia.sk`) with the
given session cookie. Redirects after a POST are passed back, not followed, because the
app recognizes a successful write by that redirect.

The session cookie gives full access to the account: do not put it in scripts or commit it.
