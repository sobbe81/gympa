# Bildkällor till Gympastjärnan

## Vendelsö GF och Vikingahallen

Klubbmärket [vgf.webp](vgf.webp) är det vita emblem som används på [Vendelsö GF:s webbplats](https://www.vendelsogf.se/sida/?ID=241344). [Originalfilen](https://cdn.sportadmin.se/517/76ea9b3e1994a8e2df7055056a55399e01e816ae78696a843a879d2473b00bdf_L.webp) ligger hos SportAdmin. Märket tillhör föreningen. Spelet är ett privat familjeprojekt och är inte utgivet av föreningen.

3D-hallen är byggd i kod med inspiration från [föreningens beskrivning](https://www.vendelsogf.se/sida/?ID=241344) och [interiörbilden från Vikingahallen på sidan 19 i Huddinge kommuns förstudie](https://sammantraden.huddinge.se/welcome-sv/namnder-styrelser/kultur-och-fritidsnamnden/kultur-och-fritidsnamnden/agenda/bilaga-1-forstudie-forutsattningar-och-behov-av-specialhall-for-gymnastikpdf?downloadMode=download#page=19). Träribbor, mattor, trampoliner och skumgrop har modellerats för spelet. Skyltarnas utformning, mått och placering är konstnärliga val. Inga hallfoton eller fotografier av personer är inbyggda i spelet.

## Dräkt och gymnaster

Dräktens mönster är ritat i kod efter familjens foto. Det har svart grund, ett V i klarblått, en tunn vit kant och svarta leggings. Fotot följer inte med spelet.

De tre påhittade gymnasterna och spelarens egen gymnast är byggda i [athlete.mjs](../src/athlete.mjs). Menyernas [gymnaster](gymnaster.webp), [porträtt](portratt.webp), [fyra grenar](grenar-tm1.webp), [frisyrer](frisyrer.webp) och [rörelsebilder](ovningar.webp) renderas av [portraits.mjs](../scripts/portraits.mjs) från samma tredimensionella modeller. [Porträttvyn](../src/portrait.mjs) skapar spelarens egna bilder lokalt i webbläsaren.

## Tävling

[Menybilden](tavling.webp) visar Mira, Ayla och Leo med samma flagga som i defileringen. [Gången och hälsningen](../src/motion.mjs) är animerade i kod. [Flaggorna och lagets uppställning](../src/parade.mjs) används i både 3D och Canvas. Kör `npm run art -- tavling` för att skapa om bilden.

[Defileringsmusiken](defilering.m4a) är de första 30 sekunderna av musiken i den egna inspelningen, med tystnaden i början bortklippt och en kort uttoning i slutet. Bara detta utdrag följer med i spelet.

## Fristående

[Menybilden](fristaende.webp) är renderad från balansställningen 4,7 sekunder in i programmet. Kör `npm run art -- fristaende` för att skapa om den.

[Rörelsespåret](fristaende.bin) bygger på familjens film. Kroppens rörelser har spårats lokalt och anpassats till spelets gymnast. Fotisättningar, hjulningen och stora delar av golvserien är animerade för hand med filmen som referens. Inga bildrutor från filmen ingår i spelet.

Spåret har 3 936 bildrutor med 30 bilder per sekund. Varje bildruta har 55 signerade 16-bitars heltal i little-endian. Först kommer höftens position i millimeter och rotationerna för bäcken, överkropp och huvud. Sedan följer höger och vänster sida med riktningarna för lår, underben, överarm och underarm samt rotationerna för fot och hand. Riktningar och kvaternioner (x, y, z, w) är skalade med 32 767. [Rörelsemotorn](../src/motion.mjs) interpolerar mellan bildrutorna.

[Ljudspåret](fristaende.m4a) är filmens ursprungliga AAC-ljud utan omkodning. Det ingår även i den fristående HTML-filen och följer med om spelet delas eller publiceras. [Uppspelningen](../src/dance.mjs) använder ljudets tidsposition för att synkronisera rörelserna.

## Illustrationer från den första versionen

Startmenyn använder fortfarande den illustrerade hallen. De äldre bilderna på gymnasterna sparas här som versionshistorik. De ingår inte i den nya spelfilen. Illustrationerna skapades med det inbyggda bildverktyget Imagegen. Nedan står de ursprungliga bildinstruktionerna.

### Gymnastikhallen

[hall.webp](hall.webp)

```text
Use case: illustration-story. Asset type: a finished panoramic background plate for a beautiful 2D animated gymnastics game. Very wide landscape 16:9 edge-to-edge picture, no text or UI and NO people. 
An inviting sunny Scandinavian gymnastics training hall in late spring. View from the SIDE, looking level, square on to the distant long wall. A very spacious unobstructed gym. Across the middle distance there are huge nearly floor-to-ceiling multi-pane rectangular windows with ivory frames, looking out at fluffy clouds in a radiant aqua-blue sky and rounded lush mint and turquoise tree canopies, and soft blue hills. Warm pale honey wood paneling along the lower wall, a few gym wall bars at far left, a pair of small wooden gymnastics rings hanging near the far left edge and some distant neatly stacked soft pastel mats and a balance beam confined to the far right edge. Pale turquoise and periwinkle exposed curved roof beams by the very top. One graceful string of small pink, yellow, aqua and lavender triangular party pennants sweeping across the top of the windows. The bottom 30% of the image is floor. Some honey colored polished floorboards in sun and shadow near the back wall. An enormous unbroken pastel cornflower blue-lavender gymnastics floor mat fills the entire width of the foreground, its far side running straight horizontally at 78% of image height. A crisp white trim line near the sides of this mat. Catch long diagonal patches of light from the windows on the mat. Keep the central area wide open, uncluttered for characters and buttons to be added later. 
Style: lush hand-painted background art for a high-end animated cartoon film, beautifully designed simplified shapes and cel-shaded color blocks, clean precise linework, soft gradients, rich cyan sky, lavender shadows, fresh summery sun glow and a few glinting dust motes. Saturated but light, warm, dreamy and festive, gorgeous atmospheric depth, cheerful sporty kids' game. No photography, no 3D, no words, no signs, no letters, no watermark, no characters, no furniture in foreground, no border.
```

### Mira

[mira.webp](mira.webp)

```text
Use case: illustration-story. Asset type: a single full-body transparent PNG key art cutout, the playable gymnast of an original delightful kids' game. 
Draw a very charismatic, joyful young cartoon girl gymnast with an exuberant smile soaring toward the right in a gorgeous, dynamic gymnastics split leap. She has big sparkling chocolate brown eyes, lightly sun-kissed warm peach skin, a few tiny freckles, a round face with rosy cheeks, and shiny dark chestnut brown hair swept up into a single high flowing ponytail held by a pink scrunchie with a tiny gold star hair clip. Her hair swooshes to the left behind her in graceful curled locks. Her face is turned 3/4 towards us, both eyes visible, beaming happily. Wearing a sporty fitted long-sleeve gym team top with a beautiful deep violet to lavender gradient, a bright pink and white sweeping chevron across the chest, tiny glints of silver and a prominent little gold five-point star on her chest, and opaque deep purple mid-thigh length fitted gymnastics shorts. Tiny white gymnastics slippers on both feet. Modest, wholesome athletic outfit. 
Action: a classic big joyful airborne split leap. Both straight legs elegantly extended with toes pointed, one reaching to the right, one reaching behind to the left, both feet slightly below hip level. Her forward arm reaches up diagonally to the top right of the image with a graceful open hand, the other arm extends outward behind her to the left. Natural, correct anatomy. Compact cute animated character proportions, a big expressive head, about 4 heads tall if standing.
Style: spectacular polished cartoon character key art for a modern 2D game. Hand-drawn confident flowing dark plum outlines with varied line weights, bright vibrant candy colors, sophisticated cel shading, rich glossy highlights, warm sunlight on her hair, thin cool rim light. A mischievous, athletic character with expressive features. Clean silhouette, glossy layered locks of hair. 
Composition: landscape format almost square. Show the ENTIRE figure including every toe and finger with a little transparent margin all around. The gymnast alone, alpha background, no cast shadow, no ground, no surround, no text, no lettering, no external decorative elements or effects, no floating particles, no sticker border, no logo.
```

### Ayla och Leo

[lag.webp](lag.webp) · Mira användes som stilreferens.

```text
Use case: stylized-concept. A two-character sprite sheet of transparent full-body cartoon cutouts for a gymnastics game. Very wide landscape format, at least 2:1. Use the reference image ONLY as a reference for the joyful art style, athletic split-leap pose, costume design, rendering and proportions. Make TWO different new original characters, both in this joyous rightward midair leap. They are separate cutouts side by side, with a large empty TRANSPARENT gap between them and space around ALL their extremities. Do NOT draw the reference gymnast. No overlap whatsoever. Neither crosses the center of the image. 
LEFT HALF: a cheerful young girl gymnast with rich dark brown skin, sparkling dark eyes and shiny dark curly hair in a single large high rounded fluffy curly puff with a bright yellow scrunchie and a gold star hair clip. Wears a raspberry-pink long-sleeve gym team top with a bright coral and white swooping chevron, a golden star on her chest, fitted opaque dark plum mid-thigh length gymnastics shorts and tiny white gymnastics slippers. 
RIGHT HALF: a cheerful young boy gymnast with light peach skin, a few freckles, big sparkling blue eyes and short, thick, swooping golden blond hair, a tousled forelock. A sporty short-sleeve royal-blue gym team t-shirt with a bright cyan and white swooping chevron, with gold star on his chest, navy blue gymnastics shorts to mid-thigh and white gymnastics slippers. 
Each one leaps high toward the right with outstretched legs and extended pointed feet, one arm reaches diagonally up to the right, the other trailing behind, big happy smiles towards the viewer. They are two separate self-contained sprites, each in its own half, far apart, the SAME SIZE. Clean line art, polished highlights, beautiful vibrant colors, elegant cel shading, same distinctive cute character design as the reference. Natural correct anatomy. Transparent empty background, no cast shadows, no additional elements, no floating particles, no text, no sticker borders. No cropping, both athletes must be visible from fingers to toes.
```

### De tre grenarna

[grenar.webp](grenar.webp) · Bilderna på Mira, Ayla och Leo användes som stilreferenser.

```text
Use case: stylized-concept. A PNG sprite sheet of THREE separate small cartoon game illustrations, equally spaced in ONE HORIZONTAL ROW. Extra-wide 3:1 canvas divided into thirds. The three illustrations do not touch, sit on a transparent background with clear empty TRANSPARENT space on all sides. Each one centered in its own square third. These are icons for three different gymnastics events in a kid's game. Use the same three cartoon athletes and same saturated, sunny polished hand-drawn game art style as our references, simplify each athlete into a cute chibi version with clear silhouette and readable at 128px. 
1. LEFT THIRD: the curly-haired girl from reference 2 with rich deep brown skin, a high black curly puff with gold ribbon, pink long-sleeve gym team top with a gold star, plum sports shorts and white slippers, doing an energetic classic CARTWHEEL, hands firmly planted on a thick blue rectangular gym mat in 3/4 perspective, legs spread apart in a huge V shape mid-cartwheel. Both legs are straight, one leg points up to the left, the other points to the right. 
2. MIDDLE THIRD: the blond boy from reference 2 in a blue sports tee, dark blue gym shorts and white slippers, doing a smiling TUCK JUMP to the right off of a bright orange-red little gymnastics springboard with metal springs under it. The boy is upright in the air with both knees tucked up to his chest, arms outstretched wide, the springboard underneath him. 
3. RIGHT THIRD: the girl gymnast from reference 1 with chestnut ponytail, violet long-sleeve sport top with a gold star, purple shorts and white slippers, doing a perfect upside-down vertical straight HANDSTAND with legs straight up pointing to the sky together, supported on both hands on a little horizontal aqua gym mat. 
Full figures, natural anatomy in each pose, hands and feet all visible. Confident dark plum outlines, gorgeous rich colors, high quality cel shading. Keep all three at a consistent scale. NO frames, NO badges, NO floating special effects, NO stars outside of outfits, NO words or numbers, NO lettering or symbols. No backdrop, no dividing lines, no borders.
```


