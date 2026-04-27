-- ============================================================================
-- masahah · 0005_translations
-- Per-locale translations for user-generated content. A separate translation
-- table (not jsonb columns) so each locale can carry its own tsvector index
-- with the right Postgres text-search configuration. Arabic search uses the
-- 'arabic' regconfig if present, otherwise 'simple' as a graceful fallback.
-- ============================================================================

-- Use 'arabic' if Postgres ships with it (PG 13+ on most distros), else 'simple'.
do $$
begin
  perform 1 from pg_ts_config where cfgname = 'arabic';
  if not found then
    create text search configuration arabic ( copy = simple );
  end if;
end $$;

create table space_translation (
  space_id      uuid not null references space(id) on delete cascade,
  locale        text not null check (locale in ('ar','en')),
  name          text not null,
  description   text,
  search_ar     tsvector,
  search_en     tsvector,
  primary key (space_id, locale)
);
create index space_translation_search_ar_idx on space_translation using gin (search_ar);
create index space_translation_search_en_idx on space_translation using gin (search_en);

create or replace function space_translation_set_search() returns trigger as $$
begin
  if new.locale = 'ar' then
    new.search_ar := to_tsvector('arabic', coalesce(new.name,'') || ' ' || coalesce(new.description,''));
    new.search_en := null;
  else
    new.search_en := to_tsvector('english', coalesce(new.name,'') || ' ' || coalesce(new.description,''));
    new.search_ar := null;
  end if;
  return new;
end;
$$ language plpgsql;

create trigger space_translation_search_trg
  before insert or update of name, description, locale on space_translation
  for each row execute function space_translation_set_search();

create table amenity_translation (
  amenity_id  uuid not null references amenity(id) on delete cascade,
  locale      text not null check (locale in ('ar','en')),
  label       text not null,
  primary key (amenity_id, locale)
);

-- Seed amenity labels so the renter UI is bilingual day-one.
insert into amenity_translation (amenity_id, locale, label)
select a.id, l.locale, t.label from amenity a
  join (values
    ('wifi',             'en', 'Wi-Fi'),
    ('wifi',             'ar', 'واي فاي'),
    ('printer',          'en', 'Printer'),
    ('printer',          'ar', 'طابعة'),
    ('coffee',           'en', 'Coffee'),
    ('coffee',           'ar', 'قهوة'),
    ('parking',          'en', 'Parking'),
    ('parking',          'ar', 'موقف سيارات'),
    ('prayer_room',      'en', 'Prayer room'),
    ('prayer_room',      'ar', 'غرفة صلاة'),
    ('quiet',            'en', 'Quiet zone'),
    ('quiet',            'ar', 'منطقة هادئة'),
    ('whiteboard',       'en', 'Whiteboard'),
    ('whiteboard',       'ar', 'سبورة'),
    ('video_conference', 'en', 'Video conference'),
    ('video_conference', 'ar', 'مكالمات فيديو'),
    ('reception',        'en', 'Staffed reception'),
    ('reception',        'ar', 'استقبال'),
    ('mail_handling',    'en', 'Mail handling'),
    ('mail_handling',    'ar', 'استلام البريد')
  ) as t(key, locale, label) on t.key = a.key
  join (values ('en'),('ar')) as l(locale) on l.locale = t.locale;
