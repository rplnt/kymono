{if $user_id eq true}
{if $node.template_id eq 2 || $node.template_id eq 14}
{get_children listing_amount=$listing_amount offset=$offset orderby=$listing_order}
<script type="application/json" id="kymono.node">
{ldelim}
"node": {$node|@json_encode nofilter},
"nodeImageUrl": "{get_image_link id=$node.node_id}",
"creatorImageUrl": "{get_image_link id=$node.node_creator}",
"canWrite": {if $permissions.w eq true}true{else}false{/if},
"anticsrf": "{$anticsrf}",
"listing_amount": {$listing_amount},
"offset": {$offset},
"node_views": {$node.node_views|default:0},
"children": {$get_children|@json_encode nofilter}
{rdelim}
</script>
{else}
{if $template_event eq 'filter_by'}
{get_threaded_children link='yes' listing_amount=$listing_amount offset=$offset search_type=$post_vars.search_type search=$post_vars.node_content}
{else}
{get_threaded_children link='yes' listing_amount=$listing_amount offset=$offset orderby=$listing_order}
{/if}
<script type="application/json" id="kymono.node">
{ldelim}
"node": {$node|@json_encode nofilter},
"nodeImageUrl": "{get_image_link id=$node.node_id}",
"creatorImageUrl": "{get_image_link id=$node.node_creator}",
"canWrite": {if $permissions.w eq true}true{else}false{/if},
"anticsrf": "{$anticsrf}",
"listing_amount": {$listing_amount},
"offset": {$offset},
"node_views": {$node.node_views|default:0},
"children": {$get_threaded_children|@json_encode nofilter}
{rdelim}
</script>
{/if}
{* ?replies=1: times of the latest replies *}
{if $smarty.get.replies}
{get_user_submissions_children listing_amount=12}
<script type="application/json" id="kymono.replyTimes">
[{foreach from=$get_user_submissions_children item=reply name=replyTimes}"{$reply.node_created}"{if !$smarty.foreach.replyTimes.last},{/if}{/foreach}]
</script>
{/if}
{/if}
