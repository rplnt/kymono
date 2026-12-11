{if $user_id eq true}
{get_stats user_id=$node.node_id offset=0 listing_amount=23232323 sort_by='last_visit' orderby='desc'}
<script type="application/json" id="kymono.stats">
{ldelim}
"node": {$node|@json_encode nofilter},
"nodeImageUrl": "{get_image_link id=$node.node_id}",
"creatorImageUrl": "{get_image_link id=$node.node_creator}",
"node_views": {$node.node_views|default:0},
"visitors": [
{foreach from=$get_stats item=stat name=stats}
{ldelim}"userId": {$stat.user_id|@json_encode nofilter}, "login": {$stat.login|@json_encode nofilter}, "lastVisit": {$stat.last_visit|@json_encode nofilter}, "visits": {$stat.visits|default:0|@json_encode nofilter}, "unread": {$stat.node_user_subchild_count|default:0|@json_encode nofilter}, "booked": {if $stat.node_bookmark eq 'yes'}true{else}false{/if}, "givenK": {if $stat.given_k eq 'yes'}true{else}false{/if}, "permission": {$stat.node_permission|default:''|@json_encode nofilter}{rdelim}{if !$smarty.foreach.stats.last},{/if}
{/foreach}
]
{rdelim}
</script>
{/if}
