import { PGlite } from '@electric-sql/pglite'
import { describe, expect, it } from 'vitest'
import seed from '../../docs/seed-demo.sql?raw'
import migration from '../../supabase/migrations/20261222140000_profanity_guard.sql?raw'
import { containsProfanity } from './profanity'

const forbidden = [
  'kurwa', 'ty chuju!', 'huj', 'Jebać', 'pojebany', 'spierdalaj', 'wypierdol',
  'pizda', 'kutas', 'skurwysyn', 'gówno', 'dziwka', 'suka', 'suko!', 'cipka',
  'dupa', 'dupku', 'szmato', 'kretynie', 'idiota', 'debil', 'łajdak', 'głupek', 'gnój',
  'fuck', 'FUCKING', 'motherfucker', 'shit', 'bullshit', 'bitch', 'ass',
  'asshole', 'dumbass', 'dickhead', 'cunt', 'bastard', 'moron', 'stupid', 'fiut', 'retard',
  'sukinsyn', 'szmaciarz', 'cwel', 'imbecyl', 'frajerze', 'palant', 'bydlaku', 'tępak',
  'głupku', 'głupcze', 'ścierwo', 'śmieciu', 'whore', 'slut', 'jackass', 'wanker',
  'twat', 'loser', 'dicks', 'cock', 'pussy', 'wkurwiony', 'zajebisty', 'pierdolę',
]

const masked = [
  'ku.rwa', 'ch.u.j', 'de**bil', 'i_dio_ta', 'kur\u200bwa', 'p.i.zda!',
  'KÚRWĄ', 'gÓwN0', 'Ł4JD4K', 'kUrW@', 'd3b1l', 'p!zd@', '5uk4!',
  '$h!7', 'B1TCH', 'kurrrwa', 'fuuuuuck', 'k.u.r.w.a', 'k u r w a',
  'k*u*r*w*a', 'O k.u.r.w.a!', 'Ty d 3 b 1 l u!', 's_h_i_t', 'a.s.s.h.o.l.e',
  'k.u.rrr.w.a', 'c!p@!', 's.u.k.a z ciebie', '123kurwa123', '@kurwa', '1d1074',
  'k!u!r!w!a', 'k@u@r@w@a',
  '1d.107.4', 'p.111.zda', 'sh.111.t', 'deb.111.l',
  'ku-r-wa', 'kur\u00adwa', 'k\u0301u\uFEFFrwa', 'ł.a.j.d.a.k', 'ŠHÍÍÍT!',
  'd3b1l@example.org', 'kontakt@debil.pl', '5uk4! na końcu', 'shiitake i shit',
  'K U R W Ą', 'shiiiitake i k.u.rrr.w.a', 'p!zd@!', 'g.ó.w.n.0', 'a s s',
]

const allowed = [
  '', '!!!', 'sukienka', 'sukces', 'poduszka', 'kurtka', 'kurs', 'kurier', 'dupleks',
  'rachunek', 'analiza', 'klasyka', 'assistant', 'class', 'Scunthorpe', 'pasja',
  'studentka', 'pierogi', 'spierzchnięte', 'Hubert', 'Huta', 'as', 'asystent',
  'assessment', 'dickensowski', 'cocktail', 'Ciprian', 'przyduży', 'Sto lat!', 'gown',
  'su.kienka', 's.u.k.i.e.n.k.a', 'a s s i s t a n t', 'ku radości wszystkich', 'As i król',
  'suki3nka', 'ass1stant', 'ass!stant',
  'Sukcesów w pracy i w domu!', 'Dużo uśmiechu, pasji i samych sukcesów!',
  'Za głupie żarty w kuchni', 'ciocia', 'ciotka', 'pedały rowerowe', 'pieprz i sól',
  'nigdy', 'Nigeria', 'fagot', 'szmaragd', 'kurort', 'kurek', 'duplikat',
  'shiitake', 'SHIITAKE', 'grzyby shiitake suszone', 'zupa z shiitake', 'shiitake-świeże',
  'kurki', 'kurczak', 'kurkuma', 'kurkumina', 'kutia', 'cipolla', 'cipollini', 'pizza',
  'pasztet', 'ruchanki', 'sukiennice', 'koktajl', 'assam', 'anchois', 'szynka', 'grzyby mun',
  'pak choi', 'sriracha', 'mascarpone', 'kancelaria', 'studio', 'Biuro Rachunkowe', 'sp. z o.o.',
  '+48 455 555 555', '12 345 67 89', '500-123-456', '(+48) 123 456 789', '0048123456789',
  'tel. +48 455 555 555', 'ul. Długa 455', 'zamówienie 455 zł', 'biuro@455.pl',
  'biuro@assam.pl', 'kontakt+menu@shiitake.pl', 'asystent.1@studio-kuchnia.com',
  'ul. Karmelicka 12/4, 31-133 Kraków', 'ul. Kurkowa 5', 'al. 3 Maja 7A', 'Rynek Główny 1',
  'Który miesiąc miał najwyższy przychód?', 'Kto był największym klientem w tym roku?',
  'Jaki był food cost w maju i w grudniu?', 'Ile zamówień czeka na potwierdzenie?',
]

const catering = [
  'Buraki czerwone', 'Kapusta biała', 'Kapusta czerwona', 'Kapusta kiszona', 'Cebula biała',
  'Cebula czerwona', 'Czosnek polski', 'Marchew młoda', 'Ogórek gruntowy', 'Ogórki kiszone',
  'Por świeży', 'Pietruszka naciowa', 'Seler naciowy', 'Ziemniaki młode', 'Ziemniaki pieczone',
  'Pomidor malinowy', 'Pomidorki koktajlowe', 'Papryka żółta', 'Kalafior', 'Brokuł',
  'Szpinak baby', 'Roszponka', 'Sałata lodowa', 'Jarmuż', 'Cukinia',
  'Bakłażan', 'Fasolka szparagowa', 'Groszek zielony', 'Kukurydza', 'Ciecierzyca',
  'Pieczarki brązowe', 'Boczniaki', 'Borowiki suszone', 'Podgrzybki', 'Kurki mrożone',
  'Jabłka', 'Gruszki', 'Śliwki węgierki', 'Truskawki', 'Maliny',
  'Mąka pszenna typ 500', 'Mąka żytnia', 'Mąka ziemniaczana', 'Kasza gryczana', 'Kasza jaglana',
  'Kasza kuskus', 'Ryż basmati', 'Makaron pełnoziarnisty', 'Bułki grahamki', 'Chleb razowy',
  'Udo kurczaka', 'Filet z kurczaka', 'Pierś z kaczki', 'Schab bez kości', 'Karkówka wieprzowa',
  'Wołowina mielona', 'Łopatka jagnięca', 'Kiełbasa biała', 'Boczek surowy', 'Szynka gotowana',
  'Łosoś wędzony', 'Dorsz atlantycki', 'Śledź solony', 'Pstrąg tęczowy', 'Krewetki tygrysie',
  'Mleko 3,2%', 'Masło klarowane', 'Śmietanka 36%', 'Jogurt naturalny', 'Twaróg półtłusty',
  'Ser żółty', 'Ser kozi', 'Jaja kurze', 'Olej rzepakowy', 'Oliwa z oliwek',
  'Sól morska', 'Pieprz czarny', 'Majeranek', 'Ziele angielskie', 'Liść laurowy',
  'Gałka muszkatołowa', 'Koperek', 'Cynamon mielony', 'Szczypiorek', 'Papryka słodka',
  'Barszcz czerwony z uszkami', 'Rosół z makaronem', 'Żurek z jajkiem', 'Krupnik', 'Kapuśniak',
  'Zupa ogórkowa', 'Zupa pomidorowa z ryżem', 'Krem z dyni', 'Chłodnik litewski', 'Flaki wołowe',
  'Kotlet schabowy', 'Kotlety mielone', 'Gulasz wołowy', 'Kurczak w sosie kurkowym', 'Kaczka z jabłkami',
  'Gołąbki z ryżem', 'Bigos staropolski', 'Pierogi ruskie', 'Pierogi z kapustą i grzybami', 'Kopytka',
  'Kluski śląskie', 'Placki ziemniaczane', 'Naleśniki z serem', 'Dorsz pieczony', 'Ryba po grecku',
  'Sałatka jarzynowa', 'Sałatka grecka', 'Surówka z marchewki', 'Mizeria', 'Ćwikła z chrzanem',
  'Sos czosnkowy', 'Sos pieczarkowy', 'Pasta jajeczna', 'Jajka faszerowane', 'Śledzie w oleju',
  'Sernik krakowski', 'Szarlotka', 'Makowiec', 'Pączki z różą', 'Kremówka',
  'Kawa z mlekiem', 'Herbata zielona', 'Kompot z suszu', 'Woda gazowana', 'Lemoniada cytrynowa',
  'Przekąski zimne', 'Przystawki ciepłe', 'Dania mięsne', 'Dania rybne', 'Dania wegetariańskie',
  'Dania wegańskie', 'Dania bezglutenowe', 'Zupy i kremy', 'Dodatki skrobiowe', 'Sosy i dipy',
  'Pieczywo', 'Wędliny', 'Nabiał', 'Owoce i warzywa', 'Przyprawy',
  'Ciasta i desery', 'Napoje zimne', 'Napoje gorące', 'Zestawy lunchowe', 'Bufet śniadaniowy',
]

// Apostrof w komentarzu nie otwiera literału. W tekście dwa apostrofy oznaczają jeden.
const tokens = seed.matchAll(/--[^\n]*|\/\*[\s\S]*?\*\/|'((?:''|[^'])*)'/g)
const literals = Array.from(tokens).flatMap(([, value]) =>
  value === undefined ? [] : [value.replaceAll("''", "'")],
)
const longNotes = ['a b '.repeat(500), 'a '.repeat(997) + ' debil']

// Stałe ziarno pozwala odtworzyć wynik po zmianie reguł.
function randomSamples(count: number) {
  let state = 20261222
  function pick(values: string[]) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return values[Math.floor(state / 2 ** 32 * values.length)]
  }

  const separators = ['', ' ', '.', '-', '_', '*', '/', '\n', '\u200b', '\u0301', '!', '@', '$', '1', '0']
  const context = ['', 'o ', ' z ', ' 123', '5', ' @', '!', 'ż', 'Ł', '🍲', ' ', '  ']
  const words = [...forbidden, ...masked, ...allowed, ...catering]
  return Array.from({ length: count }, () => {
    const word = pick(words)
    const mixed = Array.from(word, (letter) => pick([letter, letter.toUpperCase(), letter.repeat(3)]))
    return pick(context) + mixed.join(pick(separators)) + pick(context) + pick(words)
  })
}

describe('containsProfanity', () => {
  it.each(forbidden)('wykrywa słowo lub jego odmianę w tekście „%s”', (text) => {
    expect(containsProfanity(text)).toBe(true)
  })

  it.each(masked)('wykrywa maskowanie w tekście „%s”', (text) => {
    expect(containsProfanity(text)).toBe(true)
  })

  it.each(allowed)('przepuszcza „%s”', (text) => {
    expect(containsProfanity(text)).toBe(false)
  })

  it('sprawdza całą notatkę przy limicie 2 000 znaków', () => {
    expect(containsProfanity(longNotes[0])).toBe(false)
    expect(containsProfanity(longNotes[1])).toBe(true)
  })

  it('przepuszcza nazwy surowców, dań i kategorii', () => {
    expect(new Set(catering).size).toBeGreaterThanOrEqual(150)
    expect(catering.filter(containsProfanity)).toEqual([])
  })

  it('przepuszcza wszystkie literały tekstowe z danych demo', () => {
    expect(literals).toContain('biuro@vertio.example')
    expect(literals).toContain('Cena uzgodniona z klientem.')
    expect(literals.filter(containsProfanity)).toEqual([])
  })

  it('zwraca ten sam wynik w TypeScript i PostgreSQL', async () => {
    const db = new PGlite()
    try {
      // Do porównania funkcji nie potrzeba tabel aplikacji ani ról Supabase.
      const [functions] = migration.split('create function private.guard_profanity()')
      await db.exec('create schema private;' + functions)
      const inputs = [
        ...forbidden, ...masked, ...allowed, ...catering, ...literals, ...longNotes, ...randomSamples(10_000),
      ]
      const { rows } = await db.query<{ blocked: boolean }>(
        'select private.contains_profanity(value) as blocked from unnest($1::text[]) with ordinality as x(value, i) order by i',
        [inputs],
      )
      expect(rows).toHaveLength(inputs.length)
      expect(inputs.filter((text, i) => containsProfanity(text) !== rows[i].blocked)).toEqual([])
    } finally {
      await db.close()
    }
  }, 30_000)
})
