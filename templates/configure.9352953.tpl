{if $user_id eq true}
<script type="application/json" id="kymono.configure">
{ldelim}
"node": {$node|@json_encode nofilter},
"canConfigure": {if $node.node_creator eq $user_id or $node.node_permission eq 'master'}true{else}false{/if},
"canEditContent": {if $node.node_creator eq $user_id or $node.node_permission eq 'master' or $node.node_permission eq 'op'}true{else}false{/if},
"anticsrf": "{$anticsrf}"
{rdelim}
</script>
{/if}
