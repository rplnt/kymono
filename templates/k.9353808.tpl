{* K list, replacing k.9301229. On node 15 (/id/15/<this>): site-wide K, as the site's K page.
   On any other node: K in that node's subtree; POST k_type=my_k or k_type=given_k for my_K / given_K.
   Paged like the site's own K pages: the user's listing_amount, from POST get_children_offset. *}
{if $user_id eq true}
{if $_POST.k_type eq 'my_k'}{assign var=k_type value='my_k'}
{elseif $_POST.k_type eq 'given_k'}{assign var=k_type value='given_k'}
{else}{assign var=k_type value=''}{/if}
{get_movement_params children_count=$node.node_children_count}
{if $node.node_id eq 15}
{assign var=k_type value=''}
{get_k}
{elseif $k_type}
{get_k vector=$node.node_vector k_type=$k_type}
{else}
{get_k vector=$node.node_vector}
{/if}
<script type="application/json" id="kymono.k">
{$get_k|@json_encode nofilter}
</script>
<script type="application/json" id="kymono.kNode">
{ldelim}
"node": {$node|@json_encode nofilter},
"nodeImageUrl": "{get_image_link id=$node.node_id}",
"creatorImageUrl": "{get_image_link id=$node.node_creator}",
"kType": "{$k_type}",
"listing_amount": {$listing_amount|default:0},
"offset": {$offset|default:0}
{rdelim}
</script>
<script type="application/json" id="kymono.anticsrf">"{$anticsrf}"</script>
{/if}
