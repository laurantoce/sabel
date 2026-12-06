# Bags — a special section

The collection follows [mockup.html](mockup.html), which uses invented data and includes
earlier design ideas. It is a gift for
the owner's girlfriend, who uses her own account.

## Agreed

- The section appears **with the first bag** and not before: no menu entry, banner or empty
  state for someone with no bags. A bag is a garment with `subType === 'bag'`
  (`garment-types.ts`); older free-text sub types such as "borsa" should count too.
- Bags get their own **hang tag** (leather luggage tag with hole and cord, in the bag's
  color). The stitched label stays for clothes.
- The hang tag uses a shared cut and a tint from each bag's saved color. The garment name
  and its existing photo identify the model. Per-model artwork and tag themes are deferred.
- **Showcase** ("La collezione"): bags on shelves, filterable by brand, entered from the
  passport. Bags stay in the wardrobe grid like any garment.
- **Passport**: one original ink stamp per owned brand, shown as a booklet on the profile; its
  header opens the collection. The stamp date is the first purchase date among her bags of that
  brand. Known makers add city and country along the edge (round or oval stamp; the country
  moves to the top when the city is unknown) and fall back to "since <year>" without a date;
  other brands get a rectangle with name and date.
- The country is the maker's. Do not write "made in": it is not known for a single bag.
- Bag and brand counts consider owned bags only.
- Achievements were removed at the owner's request.

## Data

- `bag-collection.ts` holds the bag detection and the maker metadata keyed by normalized brand.
  A brand without verified metadata gets a stamp with its name.
- There is no bag table: bags are garments. The maker list is short and in code; alternative
  spellings ("LV", "MK") map to one key.
- The passport is computed from existing garments. The bag detail uses existing outfits for
  its outfit count.

## Images and facts

- Hero images are **her own photos** (the app already removes backgrounds) or original
  illustrations/motifs made for the app. Do not copy official logos, monograms, real brand
  labels or product photos from the web.
- Personal dedications are private: if wanted, keep them in the garment notes, not in code.
- Founding city and year, checked on 2026-11-26. Verify any new one before showing it, and
  leave out the city or year the sources disagree on. "Official" means the maker's own pages.
  - Coccinelle: Sala Baganza, 1978
    ([official](https://www.coccinelle.com/eu_en/coccinellehistory))
  - Tramontano: Naples, 1865 ([official](https://tramontano.it/))
  - Borbonese: Turin, 1910 ([Wikipedia](https://it.wikipedia.org/wiki/Borbonese_(azienda)),
    year also [official](https://www.borbonese.com/))
  - Bottega Veneta: Vicenza, 1966 ([Wikipedia](https://en.wikipedia.org/wiki/Bottega_Veneta))
  - Braccialini: Florence, 1954
    ([official](https://www.braccialini.it/public/download/press/company-profile-202602.pdf))
  - Coach: New York, 1941 ([official](https://www.coach.com/coach-story.html))
  - Fendi: Rome, 1925
    ([official](https://fendi.com/au-en/cm/inside-fendi/about-fendi/the-history-of-fendi))
  - Furla: Bologna, 1927 ([official](https://www.furla.com/nl/en/history))
  - Gherardini: Florence, 1885 ([official](https://www.gherardini.com/en/pages/aboutgherardini))
  - Gucci: Florence, 1921 ([Britannica](https://www.britannica.com/topic/Gucci))
  - Il Bisonte: Florence, 1970 ([official](https://ilbisonte.com/en/pages/50th-anniversary))
  - Liu Jo: Carpi, 1995 ([Wikipedia](https://en.wikipedia.org/wiki/Liu_Jo))
  - Longchamp: Paris, 1948
    ([official](https://www.longchamp.com/gb/en/la-maison-longchamp/the-origins-of-the-maison/))
  - Louis Vuitton: Paris, 1854
    ([official](https://eu.louisvuitton.com/eng-e1/magazine/articles/heritage))
  - Michael Kors: New York, 1981 ([official](https://www.michaelkors.com/about-us.html) for
    the year)
  - Prada: Milan, 1913 ([Wikipedia](https://en.wikipedia.org/wiki/Prada))
  - The Bridge: Scandicci, 1969 ([Wikipedia](https://en.wikipedia.org/wiki/The_Bridge_(brand)))
  - Balenciaga: San Sebastián, 1917
    ([museum story](https://artsandculture.google.com/story/IQXhmB4lq04sLg); Wikipedia's
    infobox says 1919)
  - Celine: Paris, 1945 ([Wikipedia](https://en.wikipedia.org/wiki/Celine_(brand)))
  - Chanel: Paris, 1910 ([official](https://www.chanel.com/au/about-chanel/the-house-of-chanel/1910/))
  - Guess: Los Angeles, 1981 ([official](https://journal.guess.eu/?p=133))
  - Hermès: Paris, 1837
    ([official](https://www.hermes.com/be/en/content/235056-six-generations-of-artisans/))
  - Mario Valentino: Naples, 1952
    (trade listings: [FashionUnited](https://fashionunited.com/companies/mario-valentino),
    [FMD](https://fashionmodeldirectory.com/brands/mario-valentino)). A different maker
    from Valentino Garavani; a bare "Valentino" gets the plain stamp.
  - Patrizia Pepe: Florence, 1993 ([official](https://www.patriziapepe.com/about/))
  - Saint Laurent: Paris, 1961
    ([museum](https://museeyslparis.com/en/biography/la-creation-de-la-maison-de-couture-yves-saint-laurent))
  - Salvatore Ferragamo: Florence, 1927
    ([FundingUniverse](https://www.fundinguniverse.com/company-histories/salvatore-ferragamo-italia-s-p-a-history))
  - Tory Burch: New York, 2004 ([official](https://www.toryburch.com/en-us/about-us))
  - Valentino Garavani: Rome, 1960
    ([official](https://www.valentino.com/v-universe/maison/history))
- Partial, because sources disagree:
  - City only: Carpisa, Naples ([official](https://www.carpisa.it/it-it/pages/chi-siamo));
    Dior, Paris ([company](https://dior-finance.com/en/historique-copie-en) says 1946,
    [LVMH](https://www.lvmh.com/en/our-maisons/fashion-leather-good/christian-dior) 1947);
    Pinko, Fidenza ([Wikipedia](https://en.wikipedia.org/wiki/Pinko_(fashion)),
    [official](https://www.pinko.com/corporate-history/history.html) says late 1980s);
    Twinset, Carpi ([FashionUnited](https://fashionunited.com/companies/twinset), others
    say 1990).
  - Country and year: Piquadro, 1987 ([Wikipedia](https://en.wikipedia.org/wiki/Piquadro));
    O bag, 2009 ([official](https://obag.eu/cn/history)); Kate Spade, 1993
    ([Wikipedia](https://en.wikipedia.org/wiki/Kate_Spade_New_York)).
  - Country only: Tod's ([official](https://tods.com/ca-en/History-of-Tods)).

`frontend/e2e/bag-collection.spec.ts` covers the first-bag passport, legacy bag types, brand
filtering and the passport on the profile.
