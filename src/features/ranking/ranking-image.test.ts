import { describe, expect, it } from 'vitest'
import { FIRST_PAGE_ROWS, NEXT_PAGE_ROWS, paginate } from './ranking-image'

const list = (n: number) => Array.from({ length: n }, (_, i) => i)
const sizes = (n: number) => paginate(list(n)).map((p) => p.length)

describe('ranking image pages', () => {
  it('fits 8 rows on the first image and 13 on the next ones', () => {
    expect(FIRST_PAGE_ROWS).toBe(8)
    expect(NEXT_PAGE_ROWS).toBe(13)
  })

  it('makes one image for a short ranking', () => {
    expect(sizes(1)).toEqual([1])
    expect(sizes(8)).toEqual([8])
  })

  it('joins a tail of one or two rows to the image before', () => {
    expect(sizes(9)).toEqual([9])
    expect(sizes(10)).toEqual([10])
    expect(sizes(8 + 13 + 2)).toEqual([8, 15])
  })

  it('starts a new image when the tail has three rows or more', () => {
    expect(sizes(11)).toEqual([8, 3])
    expect(sizes(21)).toEqual([8, 13])
    expect(sizes(30)).toEqual([8, 13, 9])
  })

  it('keeps every row, in order', () => {
    const pages = paginate(list(40))
    expect(pages.flat()).toEqual(list(40))
  })
})
