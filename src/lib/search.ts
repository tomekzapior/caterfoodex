// Wyszukiwanie dań: wpisany tekst trafia w nazwę dania albo w całą kategorię.
// „zupa” pokazuje kategorię Zupy, „zupa p” już tylko dania z takim fragmentem nazwy.

/** Małe litery bez polskich znaków i zbędnych spacji, żeby „losos” znalazł „Łosoś”. */
export function foldText(text: string): string {
  return text
    .toLocaleLowerCase('pl-PL')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/\s+/g, ' ')
    .trim()
}

/** „zupa” i „zupy”, „danie” i „dania”, „dodatek” i „dodatki”: wspólny początek, inna końcówka. */
function sameStem(left: string, right: string): boolean {
  if (left === right) return true
  let shared = 0
  while (shared < left.length && shared < right.length && left[shared] === right[shared]) shared += 1
  return shared >= 3 && left.length - shared <= 2 && right.length - shared <= 2
}

function matchesCategory(needle: string, category: string): boolean {
  // Jedna litera trafiałaby w kilka kategorii naraz.
  if (needle.length < 2) return false
  const needleWords = needle.split(' ')
  const categoryWords = category.split(' ')
  for (let start = 0; start + needleWords.length <= categoryWords.length; start += 1) {
    const fits = needleWords.every((word, index) => {
      const target = categoryWords[start + index]
      const typing = index === needleWords.length - 1
      return (typing && target.startsWith(word)) || sameStem(word, target)
    })
    if (fits) return true
  }
  return false
}

/** Zwraca funkcję, która sprawdza jedno danie. Pusty tekst przepuszcza wszystko. */
export function createDishMatcher(query: string) {
  const needle = foldText(query)
  return (dishName: string, categoryName: string | null | undefined): boolean => {
    if (needle === '') return true
    if (foldText(dishName).includes(needle)) return true
    return categoryName ? matchesCategory(needle, foldText(categoryName)) : false
  }
}
