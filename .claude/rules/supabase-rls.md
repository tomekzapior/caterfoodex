# Bezpieczeństwo Supabase

RLS gate'uje wiersze, nie kolumny. Przy każdej tabeli z kolumną dającą uprawnienia (role, is_admin, tier) ustaw kolumnowe granty, nie tylko policy:

```sql
revoke all on public.<tabela> from anon;
revoke all on public.<tabela> from authenticated;
grant select on public.<tabela> to authenticated;
-- opcjonalnie: grant update (bezpieczne_kolumny) on public.<tabela> to authenticated;
```

Zasady:
- RLS włączone na każdej tabeli w public, domyślnie deny.
- anon key jest publiczny (jedzie do frontu), bezpieczeństwo stoi na RLS, nie na ukrywaniu klucza.
- service_role key nigdy w froncie ani pod prefiksem VITE_. Tylko po stronie serwera.
- Testy negatywne RLS: zaloguj się jako obcy user i sprawdź, że cudzych danych nie widzisz.
