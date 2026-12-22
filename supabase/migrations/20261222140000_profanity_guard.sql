-- Listę i reguły zmieniaj razem z src/lib/profanity.ts.
create function private.profanity_word(p_word text) returns boolean
language plpgsql immutable strict set search_path = ''
as $$
declare
  v_word text collate "C" := '';
  v_letter text;
  -- Tak samo skracamy powtórzenia w rdzeniach i w sprawdzanym słowie.
  v_roots constant text := regexp_replace(
    'kurew|chuj|huj|pizd|kutas|dziwk|sukinsyn|cwel|szmaciar|'
    'debil|idiot|kretyn|imbecyl|frajer|palant|lajdak|bydlak|tepak|'
    'glupek|glupk|glupc|gnoj|scierwo|smieciu|fiut|'
    'fuck|motherfuck|shit|bullshit|bitch|bastard|cunt|whore|slut|'
    'asshole|dumbass|jackass|dickhead|wanker|twat|moron|stupid|loser|retard'
    collate "C", '([a-z])\1+', '\1', 'g');
begin
  if length(p_word) < 3 then return false; end if;
  if p_word ~ '^a+s{2,}$' then return true; end if;
  -- Odwołanie wsteczne w wyrażeniu regularnym jest kosztowne przy długich słowach.
  -- Najdłuższy rdzeń z przedrostkiem ma 11 liter. Dwunasta rozróżnia pełne słowo i prefiks.
  foreach v_letter in array string_to_array(p_word, null) loop
    if v_letter <> right(v_word, 1) then
      v_word := v_word || v_letter;
      exit when length(v_word) = 12;
    end if;
  end loop;
  if starts_with(v_word, 'shitake') then return false; end if;
  return v_word ~ ('^(' || v_roots || ')')
    or v_word ~ '^(?:s|w|wy|za|roz)?kurw'
    or v_word ~ '^(?:do|na|od|po|prze|przy|roz|u|w|wy|z|za)?jeb'
    or v_word ~ '^(?:do|na|od|po|prze|przy|roz|s|u|w|wy|za)?pierd[ao]l'
    or v_word ~ '^gown(?:[oaeu]|om|ami|ach|i\w*)$'
    or v_word ~ '^suk(?:[aeio]|om|ami|ach)$'
    or v_word ~ '^dup(?:[aeyo]|ie|ek|k\w*|sk\w*|cz\w*)$'
    or v_word ~ '^cip(?:[aeyo]|ie|k\w*)$'
    or v_word ~ '^szmat(?:[aeyo]|om|ami|ach)$'
    or v_word ~ '^dicks?$'
    or v_word ~ '^cocks?$'
    or v_word ~ '^pus(?:y|ies)$';
end;
$$;

create function private.contains_profanity(p_text text) returns boolean
language plpgsql immutable set search_path = ''
as $$
declare
  v_symbols constant text := '01!34@5$7';
  v_letters constant text := 'oiieaasst';
  v_plain text collate "C";
  v_decoded text;
  v_variant text collate "C";
  v_variants text[];
  v_spelling_only boolean;
  v_words text[];
  v_word text;
  v_spelling text;
  v_joined text;
begin
  if p_text is null or length(p_text) < 3 then return false; end if;
  -- Po rozłożeniu akcentów używamy alfabetu a-z niezależnie od ustawień bazy.
  v_plain := lower(translate(normalize(p_text, NFD), 'Łł', 'll') collate "C");
  v_plain := regexp_replace(v_plain,
    '[\u00ad\u0300-\u036f\u061c\u180b-\u180f\u1ab0-\u1aff\u1dc0-\u1dff\u200b-\u200f\u202a-\u202e\u2060-\u206f\u20d0-\u20ff\ufe00-\ufe0f\ufe20-\ufe2f\ufeff]',
    '', 'g');
  if v_plain !~ '[a-z!@$]' then return false; end if;

  -- W telefonach i adresach grupy cyfr z 4 lub 5 mogą po zamianie utworzyć wyzwisko.
  v_plain := regexp_replace(v_plain, '(?<![a-z0-9])(?=[0-9]*[45])[0-9]{3,}(?![a-z0-9])', ' ', 'g');
  v_decoded := translate(v_plain, v_symbols, v_letters);
  v_variants := array[v_decoded];
  if v_decoded <> v_plain then
    -- Wykrzyknik na końcu i separator domeny sprawdzamy niezależnie.
    v_variant := regexp_replace(v_plain, '!+(?![a-z013457!@$])', ' ', 'g');
    if v_variant <> v_plain then
      v_variants := array_append(v_variants, translate(v_variant, v_symbols, v_letters));
    end if;
    if strpos(v_plain, '@') > 0 then
      v_variants := array_append(v_variants, translate(replace(v_plain, '@', ' '), v_symbols, v_letters));
    end if;

    -- Zamieniamy tylko znaki między literami. Pozostałe oddzielają słowa.
    v_variant := regexp_replace(v_plain,
      '(?<![a-z013457!@$])[013457!@$]+|[013457!@$]+(?![a-z013457!@$])', ' ', 'g');
    if v_variant <> v_plain then
      v_variants := array_append(v_variants, translate(v_variant, v_symbols, v_letters));
    end if;
    v_variants := array_append(v_variants, v_plain);
  end if;

  foreach v_variant in array v_variants loop
    -- Bez zamiany cyfr i symboli sprawdzamy dodatkowo samo literowanie.
    v_spelling_only := v_variant = v_plain and v_plain <> v_decoded;
    v_words := regexp_split_to_array(v_variant, '[^a-z]+');
    v_spelling := '';
    for i in reverse cardinality(v_words)..1 loop
      v_word := v_words[i];
      if v_word = '' then continue; end if;
      if not v_spelling_only and private.profanity_word(v_word) then return true; end if;

      -- Od końca, żeby przyimek nie zasłonił początku słowa.
      if v_word <> repeat(left(v_word, 1), length(v_word)) then
        v_spelling := '';
        continue;
      end if;
      -- Trzecie powtórzenie nie zmienia wyniku. Nie przetwarzaj ponownie całego ciągu.
      if left(v_spelling, 2) = repeat(left(v_word, 1), 2) then continue; end if;
      v_spelling := left(v_word, 2) || v_spelling;
      if private.profanity_word(v_spelling) then return true; end if;
      if v_spelling ~ '[aiouwz]$' and private.profanity_word(left(v_spelling, -1)) then
        return true;
      end if;
    end loop;

    -- Kropki i podobne znaki mogą rozdzielać całe sylaby.
    if not v_spelling_only then
      v_joined := regexp_replace(v_variant, '(?<=[a-z])[.*_-]+(?=[a-z])', '', 'g');
      if v_joined <> v_variant then
        foreach v_word in array regexp_split_to_array(v_joined collate "C", '[^a-z]+') loop
          if private.profanity_word(v_word) then return true; end if;
        end loop;
      end if;
    end if;
  end loop;
  return false;
end;
$$;

-- Wyzwalacz może wywołać filtr bez nadawania rolom zapisującym dostępu do schematu private.
create function private.guard_profanity() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_current jsonb := to_jsonb(new);
  v_previous jsonb;
  v_field text;
  v_value text;
begin
  if tg_op = 'UPDATE' then v_previous := to_jsonb(old); end if;
  foreach v_field in array tg_argv loop
    v_value := v_current ->> v_field;
    if v_value is null or v_value is not distinct from (v_previous ->> v_field) then continue; end if;
    -- Najdłuższe pole tekstowe to notatka. Odrzuć nadmiar przed analizą treści.
    if length(v_value) > 2000 then
      raise sqlstate '22001' using message = 'Tekst przekracza dozwoloną długość.';
    end if;
    if private.contains_profanity(v_value) then
      raise sqlstate 'CF002' using message = 'Tekst zawiera niedozwolone słowo. Popraw go i zapisz ponownie.';
    end if;
  end loop;
  return new;
end;
$$;

revoke execute on function private.profanity_word(text), private.contains_profanity(text),
  private.guard_profanity() from public, anon, authenticated, service_role;

-- Nazwa profilu pochodzi z metadanych lub adresu e-mail przy tworzeniu konta.
create trigger trg_profanity before insert or update of full_name on public.profiles
for each row execute function private.guard_profanity('full_name');
create trigger trg_profanity before insert or update of name, email, phone, address, notes on public.clients
for each row execute function private.guard_profanity('name', 'email', 'phone', 'address', 'notes');
create trigger trg_profanity before insert or update of name on public.categories
for each row execute function private.guard_profanity('name');
create trigger trg_profanity before insert or update of name on public.ingredients
for each row execute function private.guard_profanity('name');
create trigger trg_profanity before insert or update of name on public.dishes
for each row execute function private.guard_profanity('name');

-- Numer i migawki nazw nadają funkcje bazy. Użytkownik podaje jedynie notatki.
create trigger trg_profanity before insert or update of notes on public.orders
for each row when (new.notes is not null) execute function private.guard_profanity('notes');
create trigger trg_profanity before insert or update of notes on public.order_items
for each row when (new.notes is not null) execute function private.guard_profanity('notes');
