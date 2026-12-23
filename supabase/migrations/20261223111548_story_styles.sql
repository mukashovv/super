alter table st_private.stories
  drop constraint stories_theme_check,
  add constraint stories_theme_check check (theme in (
    'graphite','lime','paper','orbit','sunset','receipt','velvet','lagoon','poster'
  ));
