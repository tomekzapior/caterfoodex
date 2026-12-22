import { describe, expect, it } from 'vitest'
import { createDishMatcher, foldText } from './search'

const menu: [string, string][] = [
  ['Barszcz czerwony z uszkami', 'Zupy'],
  ['Krem pomidorowy', 'Zupy'],
  ['Krem z pora i ziemniaków', 'Zupy'],
  ['Rosół z makaronem', 'Zupy'],
  ['Zupa pieczarkowa z natką', 'Zupy'],
  ['Schab w sosie pieczarkowym', 'Dania główne'],
  ['Łosoś cytrynowy z koperkiem', 'Dania główne'],
  ['Sałatka grecka', 'Sałatki'],
  ['Sernik waniliowy', 'Desery'],
  ['Kompot jabłkowy z wanilią', 'Napoje'],
  ['Mini pulpety wieprzowe', 'Finger food'],
  ['Warzywa pieczone', 'Dodatki'],
]

function find(query: string): string[] {
  const matches = createDishMatcher(query)
  return menu.filter(([name, category]) => matches(name, category)).map(([name]) => name)
}

describe('wyszukiwanie dań', () => {
  it('pusty tekst pokazuje wszystkie dania', () => {
    expect(find('  ')).toHaveLength(menu.length)
  })

  it('nazwa kategorii w dowolnej odmianie pokazuje całą kategorię', () => {
    const soups = menu.filter(([, category]) => category === 'Zupy').map(([name]) => name)
    expect(find('zupa')).toEqual(soups)
    expect(find('Zupy')).toEqual(soups)
    expect(find('zup')).toEqual(soups)
    expect(find('zupę ')).toEqual(soups)
  })

  it('dopisanie fragmentu nazwy zawęża do dania', () => {
    expect(find('Zupa p')).toEqual(['Zupa pieczarkowa z natką'])
    expect(find('zupa pieczarkowa')).toEqual(['Zupa pieczarkowa z natką'])
  })

  it('fragment nazwy działa jak dotąd, także ze środka wyrazu', () => {
    expect(find('pieczark')).toEqual(['Zupa pieczarkowa z natką', 'Schab w sosie pieczarkowym'])
    expect(find('czark')).toEqual(['Zupa pieczarkowa z natką', 'Schab w sosie pieczarkowym'])
  })

  it('kategorie z dwóch wyrazów i inne końcówki', () => {
    expect(find('danie główne')).toEqual(['Schab w sosie pieczarkowym', 'Łosoś cytrynowy z koperkiem'])
    expect(find('dania g')).toEqual(['Schab w sosie pieczarkowym', 'Łosoś cytrynowy z koperkiem'])
    expect(find('deser')).toEqual(['Sernik waniliowy'])
    expect(find('napój')).toEqual(['Kompot jabłkowy z wanilią'])
    expect(find('dodatek')).toEqual(['Warzywa pieczone'])
    expect(find('food')).toEqual(['Mini pulpety wieprzowe'])
  })

  it('polskie znaki nie są wymagane', () => {
    expect(find('losos')).toEqual(['Łosoś cytrynowy z koperkiem'])
    expect(find('salatki')).toEqual(['Sałatka grecka'])
  })

  it('podobny początek wyrazu nie otwiera obcej kategorii', () => {
    expect(find('deska')).toEqual([])
    expect(find('napar')).toEqual([])
    expect(find('zupami')).toEqual([])
  })

  it('jedna litera szuka tylko w nazwach dań', () => {
    expect(find('z')).not.toContain('Krem pomidorowy')
    expect(find('d')).not.toContain('Sernik waniliowy')
    expect(find('de')).toContain('Sernik waniliowy')
  })

  it('danie bez kategorii da się znaleźć po nazwie', () => {
    const matches = createDishMatcher('zupa')
    expect(matches('Zupa dnia', null)).toBe(true)
    expect(matches('Pierogi', undefined)).toBe(false)
  })
})

describe('foldText', () => {
  it('zdejmuje polskie znaki i nadmiarowe spacje', () => {
    expect(foldText('  Żółć   gęślą JAŹŃ ')).toBe('zolc gesla jazn')
  })
})
