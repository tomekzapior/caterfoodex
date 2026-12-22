# Limit zapisów w publicznym demo

Na jeden adres IPv4 lub jedną sieć IPv6 przypada 60 zapisów w ruchomym oknie 5 minut. Limit dotyczy żądań do interfejsu danych Supabase (Data API). Przy 60 wpisach w oknie kolejna próba zapisu otrzymuje odpowiedź HTTP 429.

## Co zużywa limit

PostgREST wywołuje `public.check_write_rate_limit()` przed obsługą żądania. Ustawienie `pgrst.db_pre_request` dotyczy roli `authenticator`. Funkcja sprawdza metodę żądania.

- Każde `POST`, `PUT`, `PATCH` lub `DELETE` objęte kontrolą zajmuje jedno miejsce, jeśli baza zatwierdzi transakcję. Zapis zamówienia z wieloma pozycjami liczy się raz.
- Funkcja może zwrócić obiekt z polem `error` bez przerwania transakcji. Przykładem jest niedozwolona zmiana statusu. Wtedy wpis w liczniku zostaje, choć zamówienie się nie zmieniło.
- Wycofanie całej transakcji usuwa też wpis w liczniku. Odrzucenie żądania przed dodaniem wpisu, w tym z powodu przekroczenia limitu, nie wydłuża blokady.
- Pozostałe metody, w tym `GET` i `HEAD`, nie zużywają limitu. Logowanie w Supabase Auth i bezpośrednie polecenia SQL odbywają się poza PostgREST.
- Funkcja pomija żądanie serwisowe tylko wtedy, gdy pole `role` w ustawieniu `request.jwt` ma wartość `service_role`. Sprawdza to pole również przy wywołaniach licznika pytań przez funkcję Edge.

Kontrolę mogą wykonać role `authenticated` i `service_role`. Rola `anon` nie ma tego uprawnienia. Próba wywołania samej kontroli przez `/rpc/check_write_rate_limit` kończy się w funkcji błędem HTTP 404 z kodem `CFX_NOT_FOUND`.

## Adres klienta

Jedynym źródłem adresu jest nagłówek `CF-Connecting-IP`. Konfiguracja zakłada, że ustawia go zaufana bramka Cloudflare. Funkcja ignoruje `X-Forwarded-For`, bo klient może dopisać do niego adres.

Dla IPv4 obowiązuje maska `/32`, dla IPv6 wspólny prefiks `/64`. Po założeniu blokady transakcyjnej dla adresu lub prefiksu funkcja zlicza wpisy nowsze niż 5 minut. Równoczesne żądania objęte tym samym licznikiem przechodzą kontrolę kolejno.

## Odpowiedzi

| HTTP | Kod | Komunikat |
|---|---|---|
| 400 | `CFX_CLIENT_IP_REQUIRED` | Nie udało się zweryfikować adresu klienta |
| 400 | `CFX_CLIENT_IP_INVALID` | Nie udało się zweryfikować adresu klienta |
| 429 | `CFX_RATE_LIMIT` | Za dużo operacji. Spróbuj ponownie za kilka minut. |

Pierwszy błąd oznacza brak lub pustą wartość nagłówka. Drugi oznacza, że adresu nie można odczytać jako `inet`. Przy przekroczeniu limitu nagłówek `Retry-After` podaje liczbę sekund do wygaśnięcia najstarszego wpisu w oknie. Czas zaokrągla się w górę, do co najmniej jednej sekundy. Odpowiedź zawiera też `X-RateLimit-Limit: 60` i `X-RateLimit-Window: 300`.

## Przechowywanie i sprzątanie

Tabela `private.write_rate_limits` przechowuje identyfikator, adres lub prefiks w kolumnie `ip` oraz czas `request_at`. Użytkownicy aplikacji nie mają do niej dostępu. Zadanie `caterfoodex-write-rate-limit-cleanup` co 5 minut usuwa wpisy sprzed co najmniej 5 minut. Wpis wypada z okna niezależnie od terminu sprzątania.

Osobno obowiązują [limity wierszy i pytań do asystenta](supabase-guide.md). [Reguła Netlify](../netlify.toml) dopuszcza 60 żądań do strony w 60 sekund z jednego adresu IP na daną domenę.

Kontrolę i harmonogram definiuje [migracja limitu zapisów](../supabase/migrations/20260718120900_write_rate_limit.sql), a uprawnienia i ochronę tabeli [migracja zabezpieczeń demo](../supabase/migrations/20261222120000_demo_write_hardening.sql).
