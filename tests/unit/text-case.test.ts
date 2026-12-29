import { describe, expect, it } from 'vitest'
import { toSentenceCase, toTitleCase } from '~/lib/text-case'

describe('toTitleCase', () => {
  it.each([
    ['Aarambh creation', 'Aarambh Creation'],
    ['aa', 'Aa'],
    ['Aadvik  store', 'Aadvik Store'],
    ['AAROGYAMM PARAMPARRIYAMM FOODS', 'Aarogyamm Paramparriyamm Foods'],
    ['ABS COLLECTION', 'Abs Collection'],
    ['ABC', 'ABC'],
    ['A M crochet', 'A M Crochet'],
    ['allmyCraft', 'AllmyCraft'],
    ['AlKhan for brass & Metal Handicrafts', 'AlKhan for Brass & Metal Handicrafts'],
    ["🌹INDU'S HOMELY DECORS 🌹", "🌹Indu's Homely Decors 🌹"],
    ['🎈prathna artful touch', '🎈Prathna Artful Touch'],
    ['Jute and fabric Braided Purse with tassel', 'Jute and Fabric Braided Purse with Tassel'],
    ["Printed Cotton Slim Fit Men's Casual Shirt", "Printed Cotton Slim Fit Men's Casual Shirt"],
    ['NAMEG Handwoven Tussar Saree | traditional silk saree', 'Nameg Handwoven Tussar Saree | Traditional Silk Saree'],
    ['SOULOVE bandhani poly-cotton saree', 'Soulove Bandhani Poly-Cotton Saree'],
    ['SAMORA | By ARTACE STUDIO', 'Samora | By Artace Studio'],
    ['SOCERTA Strategy Sprint — From Clarity to Action', 'Socerta Strategy Sprint — From Clarity to Action'],
    ['Handcrafted Modern MDF & Glass Wall Clock', 'Handcrafted Modern MDF & Glass Wall Clock'],
    ['MP Fresh Multigrain Atta – 5 KG', 'MP Fresh Multigrain Atta – 5 KG'],
    ['Hena Designs LLP', 'Hena Designs LLP'],
    ['wall art frame (9 x 9 inch)', 'Wall Art Frame (9 x 9 Inch)'],
    ['the best of india', 'The Best of India'],
    ['cotton kurta 3XL with 200g pouch', 'Cotton Kurta 3XL with 200g Pouch'],
    ['iPhone cover', 'iPhone Cover'],
    ['HANDMADE LED LAMP', 'Handmade LED Lamp'],
    ['sheconomy test account', 'SHEconomy Test Account'],
    ['SHECONOMY STORE', 'SHEconomy Store'],
  ])('%s → %s', (input, expected) => {
    expect(toTitleCase(input)).toBe(expected)
  })

  it('returns empty text for missing values', () => {
    expect(toTitleCase(null)).toBe('')
    expect(toTitleCase('   ')).toBe('')
  })
})

describe('toSentenceCase', () => {
  it.each([
    ['HANDMADE WITH LOVE. SHIPS IN 2 DAYS', 'Handmade with love. Ships in 2 days'],
    ['handmade soaps for sensitive skin', 'Handmade soaps for sensitive skin'],
    ['Made in Jaipur by SHG women. order now!', 'Made in Jaipur by SHG women. Order now!'],
    ['2 day delivery', '2 day delivery'],
  ])('%s → %s', (input, expected) => {
    expect(toSentenceCase(input)).toBe(expected)
  })
})
