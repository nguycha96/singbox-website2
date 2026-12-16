# SiNG BOX – hallintapaneeli

Avaa verkkosivuston `hallinta.html`. Kirjaudu nykyisillä myyntiraportin ylläpitäjätunnuksilla. Raportti avautuu omassa välilehdessään; siihen kirjaudutaan tarvittaessa erikseen.

## Ensimmäinen versio
- Tuotteiden ja tarjousten lisääminen ja muokkaus, tarjouskohtaiset tuotteet.
- Huoneiden tiedot, perushinnat ja päivä-/kellonaikakohtaiset hinnat.
- Viikkokohtaiset aukioloajat ja poikkeusaukiolot.
- Tuotteet, tarjoukset ja huoneet voidaan poistaa näkyvistä aktiivisuusasetuksella turvallisen historiatiedon säilyttämiseksi. Hinnoittelusäännön ja poikkeuspäivän voi poistaa erillisellä vahvistuksella.
- Yhdistelmätuotteiden ALV-jakoa ja komponentteja ei tässä versiossa luoda/muuteta; olemassa olevan yhdistelmätuotteen perustietoja voi muokata. Nykyinen ostohinnan ALV-laskentalogiikka säilytetään.
- Työvuorot, tilaus- ja varauslistat, laitteiden hallinta sekä varastonhallinta ovat seuraavia kehitysvaiheita.

## Tietoturva ja tietokanta
Supabase-migraatio `add_singbox_admin_catalog` on asennettu projektiin. `supabase/hallintapaneeli.sql` on toteutuksen lähdekoodi, ei uudelleen ajettava käyttöönottoskripti jo päivitetyssä projektissa. Alkuperäisten 29 public-taulun nimet, skeema, tietosisältö ja RLS-asetukset säilyvät.

Hallintapaneeli käyttää samaa julkaistavaa Supabase-avainta kuin raportti. Salaisia avaimia ei käytetä selaimessa. Julkiset RPC-kääreet ovat SECURITY INVOKER, käyttöoikeus vain authenticated-roolilla. Sisäiset funktiot singbox_management-skeemassa tarkistavat auth.uid():n ja report_admins-valtuutuksen jokaisella kutsulla. Skeemaa ei lisätä API:n exposed schemas -listalle. Muokkaus on rajattu nimenomaisiin tauluihin ja sarakkeisiin: tunnistetta, luontiaikaa tai laskettuja kenttiä ei voi syöttää. Vanhentunut muokkaus estetään. Lokitaulu on RLS-suojattu eikä selainkäyttäjällä ole siihen suoraa lukuoikeutta.

## Varmennus
Tietokantatestit suoritettiin transaktiossa ja peruttiin: ylläpitäjän luku, kaikkien seitsemän kohteen muokkaus, uuden tuotteen luonti, poikkeuspäivän luonti ja poisto, kirjautumattoman ja valtuuttamattoman käyttäjän esto, virheelliset hinnat ja tietoristiriidat. Testitietoja ei jäänyt tauluihin.
