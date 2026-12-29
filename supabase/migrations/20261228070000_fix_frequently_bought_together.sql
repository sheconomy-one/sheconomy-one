-- get_frequently_bought_together failed on every call because shops.shop_name
-- is varchar and the result column is text. It also filtered on the legacy
-- orders.status column, which stays 'pending'; order_status is the live state.
create or replace function public.get_frequently_bought_together(
  product_id uuid,
  max_recommendations integer default 10
)
returns table (
  id uuid,
  title text,
  price numeric,
  category text,
  shop_name text,
  frequency_score bigint
)
language plpgsql
stable
set search_path = public
as $$
begin
  return query
  with product_orders as (
    select distinct o.id as order_id
    from public.orders o
    inner join public.order_items oi on o.id = oi.order_id
    where oi.listing_id = product_id
      and (
        o.order_status::text in (
          'confirmed', 'processing', 'partially_shipped', 'shipped',
          'in_transit', 'out_for_delivery', 'delivered', 'completed'
        )
        or o.status in ('completed', 'delivered')
      )
  )
  select
    l.id,
    l.title::text,
    l.price::numeric,
    l.category::text,
    s.shop_name::text,
    count(*)::bigint as frequency_score
  from product_orders po
  inner join public.order_items oi on po.order_id = oi.order_id
  inner join public.listings l on oi.listing_id = l.id
  inner join public.shops s on l.shop_id = s.id
  where l.id <> product_id
    and l.is_active = true
    and l.listing_status = 'active'
    and l.quantity > 0
  group by l.id, l.title, l.price, l.category, s.shop_name
  having count(*) >= 2
  order by frequency_score desc
  limit max_recommendations;
end;
$$;
