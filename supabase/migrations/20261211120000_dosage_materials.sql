insert into public.materials_catalog
  (code, name, category, unit, yield_factor, default_waste_pct, ref_price_pen, notes)
values
  (
    'acero-1-4', 'Acero corrugado 1/4 pulgada', 'Acero', 'varilla', 1, 5, 10.80,
    'Precio por varilla de 9 m (2.25 kg a S/ 4.80 por kg, referencial); la compra se redondea a varillas completas.'
  ),
  (
    'acero-3-4', 'Acero corrugado 3/4 pulgada', 'Acero', 'varilla', 1, 5, 96.77,
    'Precio por varilla de 9 m (20.16 kg a S/ 4.80 por kg, referencial); la compra se redondea a varillas completas.'
  ),
  (
    'acero-1', 'Acero corrugado 1 pulgada', 'Acero', 'varilla', 1, 5, 171.50,
    'Precio por varilla de 9 m (35.73 kg a S/ 4.80 por kg, referencial); la compra se redondea a varillas completas.'
  ),
  (
    'ladrillo-caravista', 'Ladrillo caravista', 'Albañilería', 'und', 37, 7, 1.80,
    'Precio referencial por unidad; confirma la cotización local.'
  )
on conflict (code) do update set
  name = excluded.name,
  category = excluded.category,
  unit = excluded.unit,
  yield_factor = excluded.yield_factor,
  default_waste_pct = excluded.default_waste_pct,
  ref_price_pen = excluded.ref_price_pen,
  notes = excluded.notes,
  updated_at = now();
