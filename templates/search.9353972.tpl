{if $user_id eq true}
{get_movement_params}
<script type="application/json" id="kymono.search">
{ldelim}
"listing_amount": {$listing_amount|default:0},
"offset": {$offset|default:0},
"results": {if $_POST.search|count_characters >= 2}{get_search listing_amount=$listing_amount offset=$offset}[{foreach from=$get_search item=child name=search}{$child|@json_encode nofilter}{if !$smarty.foreach.search.last},{/if}{/foreach}]{else}null{/if}
{rdelim}
</script>
{/if}
