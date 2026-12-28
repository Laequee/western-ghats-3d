// Fact records for the learn page "Freshwater life of the Western Ghats" (tools/build_learn.js reads this file).
// Every record restates, in this project's own words, figures printed in one report:
//   Molur, S., Smith, K.G., Daniel, B.A. and Darwall, W.R.T. (Compilers). 2011. The Status and Distribution of Freshwater
//   Biodiversity in the Western Ghats, India. Cambridge, UK and Gland, Switzerland: IUCN, and Coimbatore, India: Zoo Outreach
//   Organisation. ISBN 978-2-8317-1381-6.
// The report allows reproduction for educational or other non-commercial purposes when the source is fully acknowledged; its
// photographs belong to their own copyright holders and are not used. Nothing here is copied text, a photograph or a redrawn figure.
//
// One record:
//   id     short name; the pages cite it as "fw:<id>"
//   en, ml what the record is about (shown in the sources list)
//   v      the figures, exactly as the report prints them (ranges as text). The checker lets a page show only numbers found here.
//   pp     where they are printed: [printed page label, page of the PDF file]. The first pair is the one the pages link to.
//   spelt  numbers the report writes as words on that page, e.g. { 3: 'three' }
//   note   set where the report is inconsistent with itself, or where a figure needs care
//   seen   what was confirmed when the page was opened in the PDF text (2026-12-28)
// A 2011 baseline: the assessments were made in 2010. Categories of individual species have changed since; see www.iucnredlist.org.
window.WG_FRESHWATER = {
  source: {
    cite: 'Molur, S., Smith, K.G., Daniel, B.A. and Darwall, W.R.T. (Compilers). 2011. The Status and Distribution of Freshwater Biodiversity in the Western Ghats, India. Cambridge, UK and Gland, Switzerland: IUCN, and Coimbatore, India: Zoo Outreach Organisation. ISBN 978-2-8317-1381-6.',
    authors: ['Sanjay Molur', 'Kevin G. Smith', 'B.A. Daniel', 'William R.T. Darwall'],
    title: 'The Status and Distribution of Freshwater Biodiversity in the Western Ghats, India',
    publisher: 'IUCN and Zoo Outreach Organisation', year: 2011, isbn: '978-2-8317-1381-6',
    url: 'https://portals.iucn.org/library/sites/library/files/documents/rl-540-001.pdf',
    redlist: 'https://www.iucnredlist.org/'
  },
  facts: [
    // ---- the report itself ----
    { id: 'published', en: 'The report: publication year and terms of reuse', ml: 'റിപ്പോർട്ട്: പ്രസിദ്ധീകരിച്ച വർഷവും പുനരുപയോഗ വ്യവസ്ഥകളും',
      v: { year: 2011 }, pp: [['ii', 4]],
      seen: 'Copyright line reads 2011; citation and ISBN as given above; reproduction allowed for educational or other non-commercial purposes with full acknowledgement; photographs stay with their copyright holders.' },
    { id: 'workshops', en: 'When the assessments were made', ml: 'വിലയിരുത്തൽ നടന്ന കാലം',
      v: { year: 2010 }, pp: [[15, 25]],
      seen: 'Two photo captions on this page date the training workshop to January 2010 and the first review workshop to October 2010, both at Coimbatore.' },
    { id: 'experts', en: 'How many experts took part', ml: 'പങ്കെടുത്ത വിദഗ്ധരുടെ എണ്ണം',
      v: { experts: 40 }, pp: [['vii', 8]], seen: 'The summary says more than 40 experts were involved, at the review workshops or by correspondence.' },
    { id: 'scope', en: 'Taxa assessed, by group', ml: 'വിലയിരുത്തിയ ജീവജാതികൾ, വിഭാഗം തിരിച്ച്',
      v: { all: 1146, fishes: 290, molluscs: 77, odonates: 171, plants: 608 }, pp: [['vii', 8], [88, 98]],
      seen: 'The summary gives 1,146 taxa: fishes 290, molluscs 77, odonates 171, aquatic plants 608. The totals row of Table 7.2 agrees.' },
    { id: 'area', en: 'Area covered by the assessment', ml: 'വിലയിരുത്തലിൽ ഉൾപ്പെട്ട പ്രദേശം',
      v: {}, pp: [['vii', 8]],
      seen: 'The area is every major river catchment that begins in the Western Ghats hotspot, so the Tapi, Krishna, Cauvery and Godavari systems are inside it. No figure is taken from this record.' },
    { id: 'plant-families', en: 'Plant families chosen for assessment', ml: 'വിലയിരുത്തലിനു തിരഞ്ഞെടുത്ത സസ്യകുടുംബങ്ങൾ',
      v: { families: 42 }, pp: [[15, 25]], seen: 'All aquatic plant species from 42 selected plant families were assessed.' },
    { id: 'sub-basins', en: 'River sub-basins used for mapping', ml: 'ഭൂപടത്തിന് ഉപയോഗിച്ച ഉപനദീതടങ്ങൾ',
      v: { subBasins: 723 }, pp: [[16, 26]], seen: 'Species were mapped to river and lake sub-basins from HydroSHEDS; 723 of them lie in the project region.' },
    { id: 'people', en: 'People who depend on these rivers', ml: 'ഈ നദികളെ ആശ്രയിക്കുന്ന ജനങ്ങൾ',
      v: { direct: 120, wider: 400 }, pp: [[6, 16]],
      seen: 'About 120 million people get drinking water, irrigation and hydropower directly from the Ghats; the wider assessment region supports about 400 million in seven states.' },
    { id: 'categories', en: 'Red List categories and which of them count as threatened', ml: 'റെഡ് ലിസ്റ്റ് വിഭാഗങ്ങളും അവയിൽ ഭീഷണി നേരിടുന്നവയായി കണക്കാക്കുന്നവയും',
      v: {}, pp: [[88, 98], [17, 27]],
      seen: 'The note under Table 7.2 (p. 88) lists all eight category names and marks CR, EN and VU as the threatened ones. Page 17 describes Critically Endangered, Endangered and Vulnerable as an extremely high, very high and high risk of extinction in the wild, and calls those three together "threatened". The report does not spell out the other five; the pages give the usual IUCN meanings for them in plain words. No figure is taken from this record.' },

    // ---- Red List status (Table 7.2 and the chapter tables) ----
    { id: 'status-fishes', en: 'Fishes: Red List counts', ml: 'മത്സ്യങ്ങൾ: റെഡ് ലിസ്റ്റ് എണ്ണം',
      v: { EX: 0, EW: 0, CR: 12, EN: 54, VU: 31, NT: 6, LC: 161, DD: 26, total: 290, threatened: 97, pctThreatened: 36.7, roundedInChapter: 37 }, pp: [[88, 98], [23, 33]],
      note: 'Table 7.2 prints 36.7% threatened; the fish chapter (p. 23) rounds the same share to 37%. The count of 97 threatened species is on p. 23.',
      seen: 'Table 7.2, fish column: CR 12, EN 54, VU 31, NT 6, LC 161, DD 26, total 290, 36.7% threatened. Table 3.1 (p. 23) has the same totals, and the text beside it says 97 species are threatened.' },
    { id: 'status-molluscs', en: 'Molluscs: Red List counts', ml: 'മൊളസ്കുകൾ: റെഡ് ലിസ്റ്റ് എണ്ണം',
      v: { EX: 0, EW: 0, CR: 0, EN: 4, VU: 3, NT: 0, LC: 51, DD: 19, total: 77, threatened: 7, pctThreatened: 12.1, roundedInChapter: 12 }, pp: [[88, 98], [54, 64], [51, 61]], spelt: { 7: 'seven' },
      note: 'Table 7.2 prints 12.1%; the mollusc chapter (p. 51) rounds it to 12%. The chapter text and its tables do not agree on the category of one bivalve, so no species is named here.',
      seen: 'Table 7.2, molluscs column: CR 0, EN 4, VU 3, NT 0, LC 51, DD 19, total 77, 12.1% threatened. Page 54 says only seven species are threatened; page 51 gives seven species (12%).' },
    { id: 'status-odonates', en: 'Dragonflies and damselflies: Red List counts', ml: 'തുമ്പികൾ: റെഡ് ലിസ്റ്റ് എണ്ണം',
      v: { EX: 0, EW: 0, CR: 0, EN: 0, VU: 4, NT: 6, LC: 115, DD: 46, total: 171, threatened: 4, pctThreatened: 3.2 }, pp: [[88, 98], [65, 75]],
      note: 'Table 7.1 on the same page misprints the number of odonates as 1,713; every other table gives 171.',
      seen: 'Table 7.2, Odonata column: CR 0, EN 0, VU 4, NT 6, LC 115, DD 46, total 171, 3.2% threatened. Table 5.1 (p. 65) agrees.' },
    { id: 'status-plants', en: 'Aquatic plants: Red List counts', ml: 'ജലസസ്യങ്ങൾ: റെഡ് ലിസ്റ്റ് എണ്ണം',
      v: { EX: 0, EW: 0, CR: 12, EN: 21, VU: 21, NT: 8, LC: 517, DD: 29, total: 608, threatened: 54, pctThreatened: 9.3 }, pp: [[88, 98], [75, 85]],
      seen: 'Table 7.2, plants column: CR 12, EN 21, VU 21, NT 8, LC 517, DD 29, total 608, 9.3% threatened. Page 75 says 54 species (9.3%) are threatened.' },
    { id: 'status-all', en: 'All four groups together: Red List counts', ml: 'നാലു വിഭാഗങ്ങളും ചേർത്ത്: റെഡ് ലിസ്റ്റ് എണ്ണം',
      v: { EX: 0, EW: 0, CR: 24, EN: 79, VU: 59, NT: 20, LC: 844, DD: 120, total: 1146, threatened: 162, pctThreatened: 15.8 }, pp: [[88, 98], [89, 99]],
      seen: 'Table 7.2, overall column: CR 24, EN 79, VU 59, NT 20, LC 844, DD 120, total 1146, 15.8% threatened. Page 89 gives 15.8% (162 species) of the species with enough data.' },
    { id: 'overall', en: 'Share threatened, Near Threatened and Data Deficient', ml: 'ഭീഷണി നേരിടുന്നവ, ഭീഷണിയുടെ വക്കിലുള്ളവ, വിവരങ്ങൾ അപര്യാപ്തമായവ: ശതമാനം',
      v: { pctThreatened: 15.8, threatened: 162, pctNearThreatened: 1.9, summaryRoundsTo: 16, pctDataDeficientSummary: 10.5, pctDataDeficientChapter: 10.4, pctDataDeficientInvertebrates: 25.8, dataDeficient: 120 }, pp: [[89, 99], ['vii', 8], ['viii', 9]],
      note: 'INCONSISTENT: the summary (p. vii) gives 10.5% Data Deficient, the synthesis chapter (p. 89) gives 10.4%. Both are shown. The summary also rounds 15.8% to "close to 16%".',
      seen: 'Page 89: 15.8% (162 species) threatened among species with enough data; none Extinct or Extinct in the Wild; Data Deficient 10.4%. Page vii: close to 16% threatened; a further 1.9% Near Threatened; about one-tenth Data Deficient (10.5%); the two invertebrate groups average 25.8%. Page viii: 120 of the 1,146 are Data Deficient.' },
    { id: 'odonate-count', en: 'Dragonflies and damselflies: species known and species assessed', ml: 'തുമ്പികൾ: അറിയപ്പെടുന്ന ജീവജാതികളും വിലയിരുത്തിയവയും',
      v: { fauna: 174, assessedSaysPage63: 174, assessedSaysPage65: 171, leftOut: 3 }, pp: [[65, 75], [63, 73]], spelt: { 3: 'three' },
      note: 'INCONSISTENT: p. 63 says 174 species were assessed; p. 65 says 171 were assessed and three were left out because they were missing from the starting list. Every table uses 171. Both are shown.',
      seen: 'Page 63: the fauna has 174 species and "a total of 174 species" were assessed. Page 65: the risk of extinction was assessed for 171 species; three were missed.' },

    // ---- endemism ----
    { id: 'endemic-fishes', en: 'Fishes found nowhere else', ml: 'മറ്റെങ്ങും കാണാത്ത മത്സ്യങ്ങൾ',
      v: { endemic: 189, pct: 65, of: 290, onlyInHotspot: 138 }, pp: [[29, 39], [22, 32]],
      note: 'INCONSISTENT with p. 4, which quotes 53% from older studies (record endemic-fishes-older). Both are shown.',
      seen: 'Page 29: 189 endemic species, 65% of the total; 138 of them restricted to the Western Ghats hotspot itself. Page 22: 290 species, 189 endemic.' },
    { id: 'endemic-fishes-older', en: 'Fish endemism quoted from older studies', ml: 'പഴയ പഠനങ്ങളിൽനിന്ന് ഉദ്ധരിച്ച മത്സ്യങ്ങളുടെ തദ്ദേശീയത',
      v: { pct: 53 }, pp: [[4, 14]],
      note: 'INCONSISTENT with p. 29 (65%). This figure is cited by the report from earlier literature in its background chapter; it is not a result of the assessment.',
      seen: 'Page 4 lists endemism by group from earlier literature and gives 53% for fish.' },
    { id: 'endemic-fishes-threat', en: 'Endemic fishes that are threatened', ml: 'ഭീഷണി നേരിടുന്ന തദ്ദേശീയ മത്സ്യങ്ങൾ',
      v: { pct: 58, threatened: 96, dataDeficient: 24, allThreatened: 97 }, pp: [[26, 36], [23, 33]],
      seen: 'Page 26: of endemic species with enough data, 58% (96 species) are threatened; another 24 endemic species are Data Deficient. Page 23: of the 97 threatened species only one is not endemic.' },
    { id: 'endemic-molluscs', en: 'Molluscs found nowhere else', ml: 'മറ്റെങ്ങും കാണാത്ത മൊളസ്കുകൾ',
      v: { endemic: 28, pct: 36 }, pp: [[55, 65]], seen: '28 endemic species, 36% of the mollusc fauna.' },
    { id: 'endemic-odonates', en: 'Dragonflies and damselflies found nowhere else', ml: 'മറ്റെങ്ങും കാണാത്ത തുമ്പികൾ',
      v: { endemicInAssessment: 56, endemicInLiterature: 69, pctOfEndemicsOnlyInRivers: 82 }, pp: [[63, 73], [65, 75]],
      note: 'INCONSISTENT: p. 63 quotes 69 endemics from the literature and, two sentences later, counts 56 endemic species in the assessment. Both are shown. No percentage is printed for this group and none is worked out here.',
      seen: 'Page 63: 174 species with 69 endemics (literature); 56 endemic species in the assessment. Page 65: 82% of the endemics live only in riverine habitats.' },
    { id: 'endemic-plants', en: 'Aquatic plants found nowhere else', ml: 'മറ്റെങ്ങും കാണാത്ത ജലസസ്യങ്ങൾ',
      v: { endemic: 148, pct: 24, of: 608 }, pp: [[81, 91]], seen: 'Of the 608 species assessed, 148 (24%) are endemic to the assessment region.' },

    // ---- where the richness is ----
    { id: 'rich-all', en: 'Sub-basins with the most species (fishes, molluscs and odonates together)', ml: 'ഏറ്റവും കൂടുതൽ ജീവജാതികളുള്ള ഉപനദീതടങ്ങൾ (മത്സ്യങ്ങൾ, മൊളസ്കുകൾ, തുമ്പികൾ ചേർത്ത്)',
      v: { topClass: '260–312' }, pp: [[89, 99], ['vii', 8]],
      rivers: ['Pamba', 'Meenachil', 'Muvattupuzha', 'Periyar', 'Karuvannur', 'Bharathapuzha', 'Chaliyar', 'Kuttiyadi', 'Valapattanam', 'Netravati', 'upper Vaippar', 'Amaravati', 'Bhavani', 'Moyar', 'upper Kabini', 'upper Cauvery'],
      note: 'Aquatic plants are left out of the combined maps, because not all plants could be mapped to sub-basins (p. 89).',
      seen: 'Page 89: highest richness 260–312 species per sub-basin; rivers listed as in the rivers field (report spellings: Bharatapuzha, Kuttyadi, Valappattanam, Vaipar). The summary (p. vii) prints the same class and list.' },
    { id: 'endemic-all', en: 'Sub-basins with the most endemic species', ml: 'ഏറ്റവും കൂടുതൽ തദ്ദേശീയ ജീവജാതികളുള്ള ഉപനദീതടങ്ങൾ',
      v: { topClass: '103–129' }, pp: [[91, 101], ['vii', 8]],
      rivers: ['Pamba', 'Manimala', 'Meenachil', 'Muvattupuzha', 'Periyar', 'Bharathapuzha', 'Chaliyar', 'Kuttiyadi', 'Valapattanam', 'upper Amaravati', 'Bhavani', 'Moyar', 'Kabini', 'upper Cauvery'],
      note: 'The summary (p. vii) gives one river list for both richness and endemism; the chapter (p. 91) gives a slightly different list for endemism (adds the Manimala; leaves out the Karuvannur, Netravati and Vaippar). The chapter list is used.',
      seen: 'Page 91: high endemic richness between 103 and 129 species per sub-basin; rivers as in the rivers field.' },
    { id: 'threatened-all', en: 'Sub-basins with the most threatened species', ml: 'ഭീഷണി നേരിടുന്ന ജീവജാതികൾ ഏറ്റവും കൂടുതലുള്ള ഉപനദീതടങ്ങൾ',
      v: { topClass: '40–48', nextClass: '31–39' }, pp: [[89, 99], ['vii', 8]],
      rivers: ['Pamba', 'Manimala', 'Meenachil', 'Muvattupuzha', 'Periyar', 'Bharathapuzha', 'upper Vaippar', 'Amaravati'],
      seen: 'Page 89: between 40 and 48 threatened species within a sub-basin; the Pamba, Manimala, Meenachil, Muvattupuzha and Periyar (all flowing into Vembanad Lake), the Bharatapuzha, the upper Vaipar and the Amaravati. Next class 31–39.' },
    { id: 'rich-fishes', en: 'Fishes: sub-basins with the most species and the most threatened species', ml: 'മത്സ്യങ്ങൾ: ഏറ്റവും കൂടുതൽ ജീവജാതികളും ഭീഷണി നേരിടുന്നവയും ഉള്ള ഉപനദീതടങ്ങൾ',
      v: { topClass: '133–160', nextClass: '114–132' }, pp: [[27, 37]],
      rivers: ['Periyar', 'Chalakudy', 'Bharathapuzha', 'Pamba', 'Chaliyar', 'upper Cauvery tributaries', 'Pambar', 'Moyar', 'Bhavani'], mostThreatened: ['Periyar', 'Chalakudy', 'Pambar'],
      seen: 'Page 27: highest fish richness 133–160 species per sub-basin in the rivers listed; 114–132 in the upper Tunga, Bhadra, Krishna and Bhima. The Periyar, Chalakkudy and Pambar have the most threatened fishes.' },
    { id: 'endemic-fishes-rivers', en: 'Fishes: sub-basins with the most endemic species', ml: 'മത്സ്യങ്ങൾ: തദ്ദേശീയ ജീവജാതികൾ ഏറ്റവും കൂടുതലുള്ള ഉപനദീതടങ്ങൾ',
      v: { topClass: '77–102' }, pp: [[29, 39]],
      rivers: ['Chaliyar', 'Bharathapuzha', 'Chalakudy', 'Periyar', 'Pamba', 'upper Bhavani', 'Tambraparni', 'upper Cauvery'],
      seen: 'Page 29: highest endemism 77–102 species per sub-basin in the Chaliyar, Bharatapuzha, Chalakkudy, Periyar and Pamba, and in upper tributaries of the Bhavani, Tambraparni and Cauvery.' },
    { id: 'rich-molluscs', en: 'Molluscs: where the most species and the most threatened species are', ml: 'മൊളസ്കുകൾ: ഏറ്റവും കൂടുതൽ ജീവജാതികളും ഭീഷണി നേരിടുന്നവയും എവിടെ',
      v: { topClass: '34–38', threatenedPerSubBasin: 3 }, pp: [[54, 64], [55, 65]], spelt: { 3: 'three' },
      seen: 'Page 54: highest mollusc richness 34–38 species per sub-basin, in the north of the region (Purna, Wardha, lower Narmada, Manjira, upper Krishna and Bhima); most threatened molluscs (three per sub-basin) in the upper Tungabhadra (Tunga, Varada), the Sharavathi and the Savitri. The page says the northern peak is probably because more studies were done there. Page 55: no threatened mollusc is recorded in the southern Ghats, probably because few studies were made there.' },
    { id: 'rich-odonates', en: 'Dragonflies and damselflies: where the most species are', ml: 'തുമ്പികൾ: ഏറ്റവും കൂടുതൽ ജീവജാതികൾ എവിടെ',
      v: { topClass: '112–128' }, pp: [[67, 77]], seen: 'Highest richness 112–128 species per sub-basin, in southern Karnataka and northern Kerala.' },
    { id: 'rich-plants', en: 'Aquatic plants: where the most species are', ml: 'ജലസസ്യങ്ങൾ: ഏറ്റവും കൂടുതൽ ജീവജാതികൾ എവിടെ',
      v: { southClass: '186–199', konkanClass: '186–232' }, pp: [[79, 89]],
      seen: 'Richness is highest (186–199) in Kerala and Tamil Nadu, for example the Chaliyar, Bhavani, Kabini, Periyar and Pamba systems; another area (186–232) runs from the Shastri to the Kali river in southern Maharashtra, Goa and northern Karnataka. The same page says not all plants could be mapped to sub-basins.' },
    { id: 'survey-bias', en: 'The report\'s own warning about where surveys were done', ml: 'സർവേകൾ നടന്ന ഇടങ്ങളെക്കുറിച്ച് റിപ്പോർട്ടിന്റെ തന്നെ മുന്നറിയിപ്പ്',
      v: {}, pp: [['viii', 9], [89, 99], [27, 37], [54, 64]],
      seen: 'Page viii: the lower documented diversity of the northern Ghats is probably due to inadequate surveys of its west-flowing rivers. Page 89: richness maps can be biased by sampling intensity; the northward decline is thought to be mainly a lack of fish data. Page 27 says the same of fishes; page 54 says mollusc richness peaks in the north because more studies were done there. No figure is taken from this record.' },

    // ---- threats ----
    { id: 'threat-pollution', en: 'Threat: pollution', ml: 'ഭീഷണി: മലിനീകരണം',
      v: { fishes: 49.7, threatenedFishes: 70, molluscs: 20, odonates: 21, fishesAgricultural: 25, summaryRoundsFishesTo: 50 }, pp: [[93, 103], ['vii', 8]],
      note: 'The summary (p. vii) rounds the fish figure to "approximately 50%"; the chapter gives 49.7%.',
      seen: 'Page 93: pollution affects 49.7% of fishes (70% of threatened fishes), 20% of molluscs and 21% of odonates; household and urban pollution is the largest source for fishes (nearly a third, printed in words), agricultural pollution next at 25%. No overall figure is given for plants.' },
    { id: 'threat-harvest', en: 'Threat: fishing and harvesting', ml: 'ഭീഷണി: മീൻപിടിത്തവും ശേഖരണവും',
      v: { fishes: 38, molluscs: 17, odonates: 7 }, pp: [[93, 103], ['vii', 8]], seen: 'Biological resource use affects 38% of fishes, 17% of molluscs and 7% of odonates. No figure for plants.' },
    { id: 'threat-development', en: 'Threat: housing and commercial development', ml: 'ഭീഷണി: പാർപ്പിട, വാണിജ്യ വികസനം',
      v: { fishes: 14, molluscs: 8, odonates: 11, plants: 11, threatenedPlants: 69 }, pp: [[93, 103], ['viii', 9]], seen: 'Residential and commercial development affects 14% of fishes, 11% of odonates, 11% of plants (69% of threatened plants) and 8% of molluscs.' },
    { id: 'threat-dams', en: 'Threat: dams and other changes to river flow', ml: 'ഭീഷണി: അണക്കെട്ടുകളും നീരൊഴുക്കിലെ മറ്റു മാറ്റങ്ങളും',
      v: { fishes: 13, molluscs: 8, odonates: 4, plants: 3, threatenedMolluscs: 71 }, pp: [[93, 103], ['viii', 9]], seen: 'Dams (natural system modifications) affect 13% of fishes, 8% of molluscs (71% of threatened molluscs), 4% of odonates and 3% of plants.' },
    { id: 'threat-invasive', en: 'Threat: invasive species', ml: 'ഭീഷണി: അധിനിവേശ ജീവജാതികൾ',
      v: { fishes: 22, threatenedFishes: 34 }, pp: [[93, 103], ['viii', 9]], seen: 'Invasive species are named as a major threat only to fishes: 22% of all fish species, 34% of threatened fishes.' },
    { id: 'threat-farming', en: 'Threat: farming and fish farming (apart from pollution)', ml: 'ഭീഷണി: കൃഷിയും മത്സ്യകൃഷിയും (മലിനീകരണം ഒഴികെ)',
      v: { odonates: 7, plants: 4 }, pp: [['viii', 9], [94, 104]], seen: 'Page viii: agriculture and aquaculture affect 7% of odonates and 4% of plants. Page 94 gives the same (the odonate figure in words).' },
    { id: 'threat-energy', en: 'Threat: energy production and mining', ml: 'ഭീഷണി: ഊർജോൽപാദനവും ഖനനവും',
      v: { fishes: 6, molluscs: 5, plants: 4 }, pp: [[94, 104], ['viii', 9]], seen: 'Energy production and mining affect 6% of fishes, 5% of molluscs and 4% of plants.' },

    // ---- protection ----
    { id: 'protected-areas', en: 'Protected areas in the Western Ghats hotspot', ml: 'പശ്ചിമഘട്ട ഹോട്ട്സ്പോട്ടിലെ സംരക്ഷിത പ്രദേശങ്ങൾ',
      v: { protectedAreas: 58, nationalParks: 14, wildlifeSanctuaries: 44, areaKm2: 13595, pctOfHotspot: 9.1, bestAboveM: 2500, leastBelowM: 500 }, pp: [[102, 112]],
      note: 'The report takes these figures from an earlier study (Bawa et al. 2007); they describe the protected-area network as it stood then.',
      seen: '58 protected areas (14 national parks, 44 wildlife sanctuaries), 13,595 km2, 9.1% of the hotspot; areas above 2,500 m best represented, areas below 500 m least. Hill streams are mostly inside protected areas; the larger rivers of the plains are largely unprotected and open to all.' },
    { id: 'no-freshwater-reserve', en: 'No protected area set up only for freshwater life', ml: 'ശുദ്ധജല ജീവജാലങ്ങൾക്കു മാത്രമായി സംരക്ഷിത പ്രദേശമില്ല',
      v: {}, pp: [[6, 16]], seen: 'The page says no protected area was created exclusively for freshwater biodiversity without a use such as a reservoir for water supply, irrigation or power. No figure is taken from this record.' },
    { id: 'kba', en: 'Potential freshwater Key Biodiversity Areas: sub-basins that qualify', ml: 'സാധ്യതയുള്ള ശുദ്ധജല പ്രധാന ജൈവവൈവിധ്യ മേഖലകൾ: യോഗ്യത നേടുന്ന ഉപനദീതടങ്ങൾ',
      v: { qualify: 479, ofSubBasins: 723, fishes: { threatened: 479, restrictedRange: 142, total: 479 }, molluscs: { threatened: 97, restrictedRange: 72, total: 133 }, odonates: { threatened: 83, restrictedRange: 118, total: 118 }, all: { threatened: 479, restrictedRange: 215, total: 479 }, thirdCriterion: 0 }, pp: [[101, 111]],
      seen: 'Page 101: 479 of 723 sub-basins qualify. Table 7.4: Criterion 1 (threatened species) fish 479, molluscs 97, odonates 83, all 479; Criterion 2 (restricted range) 142, 72, 118, 215; Criterion 3 none; totals 479, 133, 118, 479.' },
    { id: 'kba-method', en: 'Potential Key Biodiversity Areas: the tests used, and what "potential" means', ml: 'സാധ്യതയുള്ള പ്രധാന ജൈവവൈവിധ്യ മേഖലകൾ: ഉപയോഗിച്ച മാനദണ്ഡങ്ങളും “സാധ്യത” എന്നതിന്റെ അർഥവും',
      v: { rangeFishesMolluscsKm2: 20000, rangeOdonatesKm2: 50000 }, pp: [[99, 109], [102, 112]],
      seen: 'Page 99: a sub-basin qualifies if it holds a threatened species, or a species whose range is under 20,000 km2 (fishes, molluscs) or 50,000 km2 (odonates), or a set of species confined to one ecoregion. The result is a list of "potential" areas, a first step only. Page 102: the later steps toward formal designation had not been taken.' },
    { id: 'kba-top', en: 'Potential Key Biodiversity Areas: sub-basins with the most qualifying species', ml: 'സാധ്യതയുള്ള പ്രധാന ജൈവവൈവിധ്യ മേഖലകൾ: യോഗ്യതയുള്ള ജീവജാതികൾ ഏറ്റവും കൂടുതലുള്ള ഉപനദീതടങ്ങൾ',
      v: { topClassAll: '52–64', topClassFishes: '40–50', nextClassAll: '42–51' }, pp: [[102, 112], [101, 111], ['viii', 9]],
      rivers: ['Pamba', 'Manimala', 'Periyar', 'Bharathapuzha', 'Chaliyar', 'upper Bhavani', 'Moyar', 'upper Kabini'], noCover: ['Meenachil', 'upper Muvattupuzha', 'Kuttiyadi'],
      note: 'The river list for the 52–64 class is worked out from the report\'s wording on p. 102 (the fish list on p. 101, less five rivers, plus three); the report says the match with the fish list is "almost" exact.',
      seen: 'Page 101: for fishes, 40–50 qualifying species in the upper Vaipar, Amaravati, Pamba, Manimala, Meenachil, Thodupuzha, Periyar, Muppili/Manali, Bharatapuzha and Chaliyar. Page 102: all groups together, 52–64, the same without the Vaipar, Amaravati, Meenachil, Thodupuzha and Muppili, and with the upper Bhavani, Moyar and upper Kabini; in the 42–51 class the Meenachil, upper Muvattupuzha and Kuttiyadi catchments get no cover from existing Key Biodiversity Areas. Page viii names the Pamba, Manimala, Periyar, Bharatapuzha and Chaliyar.' }
  ],
  // Figures looked at and left out of the pages are listed, with the reason, in the project's research notes (research/round4/freshwater.md).
  // A second document, a 2025 review article in the Asian Journal of Environment & Ecology, was read and judged too weak to cite: no figure comes from it.
};
