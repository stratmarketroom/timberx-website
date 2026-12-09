begin;

update leads
set product_interest = 'Каркасні будинки'
where product_interest in (
  'Каркасні будинки 93 і 77 м²',
  'Каркасні будинки 93 та 77 м²'
);

commit;
