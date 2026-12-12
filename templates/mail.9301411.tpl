{if $user_id eq true}
{get_movement_params}
{if $template_event eq 'filter_by' and $post_vars.search_type eq 'mail_both' and $post_vars.mail_to neq ''}
{get_mail listing_amount=$listing_amount offset=$offset search_type='mail_both' search=$post_vars.mail_to}
{else}
{get_mail listing_amount=$listing_amount offset=$offset}
{/if}
<script type="application/json" id="kymono.mail">
{$get_mail|@json_encode nofilter}
</script>
<script type="application/json" id="kymono.mailPage">
{ldelim}
"listing_amount": {$listing_amount|default:0},
"offset": {$offset|default:0}
{rdelim}
</script>
<script type="application/json" id="kymono.anticsrf">"{$anticsrf}"</script>
{/if}
