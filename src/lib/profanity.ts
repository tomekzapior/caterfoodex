// Listę i reguły zmieniaj razem z funkcjami w 20261222140000_profanity_guard.sql.
export const PROFANITY_MESSAGE = 'Tekst zawiera niedozwolone słowo. Popraw go i zapisz ponownie.'
export const QUESTION_PROFANITY_MESSAGE = 'Pytanie zawiera niedozwolone słowo.'

const roots = [
  'kurew', 'chuj', 'huj', 'pizd', 'kutas', 'dziwk', 'sukinsyn', 'cwel', 'szmaciar',
  'debil', 'idiot', 'kretyn', 'imbecyl', 'frajer', 'palant', 'lajdak', 'bydlak', 'tepak',
  'glupek', 'glupk', 'glupc', 'gnoj', 'scierwo', 'smieciu', 'fiut',
  'fuck', 'motherfuck', 'shit', 'bullshit', 'bitch', 'bastard', 'cunt', 'whore', 'slut',
  'asshole', 'dumbass', 'jackass', 'dickhead', 'wanker', 'twat', 'moron', 'stupid', 'loser', 'retard',
].map(collapseLetters)

// Typowe przedrostki oraz konkretne końcówki tam, gdzie sam rdzeń jest zbyt szeroki.
const wordPatterns = [
  /^(?:s|w|wy|za|roz)?kurw/,
  /^(?:do|na|od|po|prze|przy|roz|u|w|wy|z|za)?jeb/,
  /^(?:do|na|od|po|prze|przy|roz|s|u|w|wy|za)?pierd[ao]l/,
  /^gown(?:[oaeu]|om|ami|ach|i\w*)$/,
  /^suk(?:[aeio]|om|ami|ach)$/,
  /^dup(?:[aeyo]|ie|ek|k\w*|sk\w*|cz\w*)$/,
  /^cip(?:[aeyo]|ie|k\w*)$/,
  /^szmat(?:[aeyo]|om|ami|ach)$/,
  /^dicks?$/,
  /^cocks?$/,
  /^pus(?:y|ies)$/,
]

const substitutions: Record<string, string> = {
  '0': 'o', '1': 'i', '!': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't',
}

function decode(text: string) {
  return text.replace(/[013457!@$]/g, (char) => substitutions[char])
}

function collapseLetters(word: string) {
  return word.replace(/([a-z])\1+/g, '$1')
}

function isBlocked(word: string) {
  // Tu liczba liter odróżnia wyzwisko od polskiego słowa „as”.
  if (/^a+s{2,}$/.test(word)) return true
  const simplified = collapseLetters(word)
  // Po skróceniu podwójnego „i” grzyby shiitake pasują do jednego z rdzeni.
  if (simplified.startsWith('shitake')) return false
  return roots.some((root) => simplified.startsWith(root)) ||
    wordPatterns.some((pattern) => pattern.test(simplified))
}

function checkSpelling(words: string[]) {
  let letters = ''
  // Czytamy od końca, żeby pojedynczy przyimek nie zasłonił początku słowa.
  for (let i = words.length - 1; i >= 0; i--) {
    const word = words[i]
    if (collapseLetters(word).length > 1) {
      letters = ''
      continue
    }

    // Trzecie powtórzenie nie zmienia wyniku.
    if (letters.startsWith(word[0].repeat(2))) continue
    letters = word.slice(0, 2) + letters
    if (isBlocked(letters)) return true
    // Ostatnia litera może być osobnym słowem.
    if (/[aiouwz]$/.test(letters) && isBlocked(letters.slice(0, -1))) return true
  }
  return false
}

function checkWords(text: string) {
  const words = text.match(/[a-z]+/g) ?? []
  if (words.some(isBlocked) || checkSpelling(words)) return true
  // Separator może rozdzielać także całe sylaby.
  const joined = text.replace(/(?<=[a-z])[.*_-]+(?=[a-z])/g, '')
  return joined !== text && (joined.match(/[a-z]+/g) ?? []).some(isBlocked)
}

// Te same zakresy znaków łączących i niewidocznych w obu środowiskach.
// Po rozłożeniu akcentów wystarczy alfabet a-z, niezależnie od języka bazy.
const ignored = /[\u00ad\u0300-\u036f\u061c\u180b-\u180f\u1ab0-\u1aff\u1dc0-\u1dff\u200b-\u200f\u202a-\u202e\u2060-\u206f\u20d0-\u20ff\ufe00-\ufe0f\ufe20-\ufe2f\ufeff]/g

export function containsProfanity(text: string): boolean {
  const normalized = text.normalize('NFD').toLowerCase().replace(ignored, '').replace(/ł/g, 'l')
  // W telefonach i adresach grupy cyfr z 4 lub 5 mogą po zamianie utworzyć wyzwisko.
  if (!/[a-z!@$]/.test(normalized)) return false
  const plain = normalized.replace(/(?<![a-z0-9])(?=[0-9]*[45])[0-9]{3,}(?![a-z0-9])/g, ' ')
  const decoded = decode(plain)
  if (checkWords(decoded)) return true
  if (plain === decoded) return false

  // Wykrzyknik na końcu i separator domeny sprawdzamy niezależnie.
  const punctuation = plain.replace(/!+(?![a-z013457!@$])/g, ' ')
  if (punctuation !== plain && checkWords(decode(punctuation))) return true
  if (plain.includes('@') && checkWords(decode(plain.replaceAll('@', ' ')))) return true

  // Znaki na brzegach mogą oddzielać słowa. W środku nie rozcinamy np. „ass1stant”.
  const insideWords = plain.replace(/(?<=[a-z])[013457!@$]+(?=[a-z])/g, decode)
  if (insideWords !== decoded && checkWords(insideWords)) return true

  // Między pojedynczymi literami te same znaki bywają separatorami.
  return checkSpelling(plain.match(/[a-z]+/g) ?? [])
}
