# SiNG BOX – hallintapaneeli

Avaa verkkosivuston `hallinta.html`. Kirjaudu nykyisillä myyntiraportin ylläpitäjätunnuksilla. Raportti avautuu omassa välilehdessään; siihen kirjaudutaan tarvittaessa erikseen.

## Ensimmäinen versio
- Tuotteiden ja tarjousten lisääminen ja muokkaus, tarjouskohtaiset tuotteet.
- Huoneiden tiedot, perushinnat ja päivä-/kellonaikakohtaiset hinnat.
- Viikkokohtaiset aukioloajat ja poikkeusaukiolot.
- Tuotteet, tarjoukset ja huoneet voidaan poistaa näkyvistä aktiivisuusasetuksella turvallisen historiatiedon säilyttämiseksi. Hinnoittelusäännön ja poikkeuspäivän voi poistaa erillisellä vahvistuksella.
- Yhdistelmätuotteiden ALV-jakoa ja komponentteja ei tässä versiossa luoda/muuteta; olemassa olevan yhdistelmätuotteen perustietoja voi muokata. Nykyinen ostohinnan ALV-laskentalogiikka säilytetään.
- Laitteet: tabletin valinta, uuden kertakäyttökoodin luominen ja parituksen katkaisu.
- Työvuorot, tilaus- ja varauslistat, laitteiden muut asetukset sekä varastonhallinta ovat seuraavia kehitysvaiheita.

## Tietoturva ja tietokanta
Supabase-migraatio `add_singbox_admin_catalog` on asennettu projektiin. `supabase/hallintapaneeli.sql` on toteutuksen lähdekoodi, ei uudelleen ajettava käyttöönottoskripti jo päivitetyssä projektissa. Alkuperäisten 29 public-taulun nimet, skeema, tietosisältö ja RLS-asetukset säilyvät.

Hallintapaneeli käyttää samaa julkaistavaa Supabase-avainta kuin raportti. Salaisia avaimia ei käytetä selaimessa. Julkiset RPC-kääreet ovat SECURITY INVOKER, käyttöoikeus vain authenticated-roolilla. Sisäiset funktiot singbox_management-skeemassa tarkistavat auth.uid():n ja report_admins-valtuutuksen jokaisella kutsulla. Skeemaa ei lisätä API:n exposed schemas -listalle. Muokkaus on rajattu nimenomaisiin tauluihin ja sarakkeisiin: tunnistetta, luontiaikaa tai laskettuja kenttiä ei voi syöttää. Vanhentunut muokkaus estetään. Lokitaulu on RLS-suojattu eikä selainkäyttäjällä ole siihen suoraa lukuoikeutta.

## Varmennus
Tietokantatestit suoritettiin transaktiossa ja peruttiin: ylläpitäjän luku, kaikkien seitsemän kohteen muokkaus, uuden tuotteen luonti, poikkeuspäivän luonti ja poisto, kirjautumattoman ja valtuuttamattoman käyttäjän esto, virheelliset hinnat ja tietoristiriidat. Testitietoja ei jäänyt tauluihin.

## Tablettien paritus ja etäuloskirjaus
Hallintapaneelin Laitteet-osiossa voi valita asiakas- tai henkilökuntatabletin ja luoda 15 minuuttia voimassa olevan kertakäyttökoodin. Koodi luodaan palvelimella satunnaisesti ja näytetään vain luomisikkunassa. Uusi koodi mitätöi saman laitteen aikaisemmat käyttämättömät, vielä voimassa olevat koodit. Se ei itsessään katkaise olemassa olevaa paritusta. Koodin kopioiminen leikepöydälle on käyttäjän valinta.

Kirjaa ulos -toiminto vaihtaa vain valitun tabletin pysyvän laitetunnisteen ja mitätöi sen käyttämättömät koodit. Kirjaa kaikki tabletit ulos vaihtaa kaikkien nykyisten tablettilaitteiden tunnisteet. Molemmat vaativat käyttäjän vahvistuksen. Tilaukset ja muut tiedot säilyvät. Uloskirjatulle laitteelle tarvitaan uusi koodi. Päivitetyt tablettisivut tarkistavat parituksen 15 sekunnin välein ja palattaessa sivulle; yhteysvirhe ei yksin poista paritusta. Palvelin hylkää vanhat tunnisteet heti, mutta offline-laitteita ei voi etätyhjentää eikä vanhan sivuversion käyttöliittymää pakottaa päivittymään. Tablettien etäuloskirjaus ei koske erillisiä Supabase Auth -käyttäjätilejä tai hallintapaneelin kirjautumisia.

Tietokantaan asennetut migraatiot: `add_singbox_admin_device_pairing` ja `add_singbox_admin_revoke_tablet_pairings`. Lähdekoodi `supabase/hallinta_laitteet.sql` ja `supabase/hallinta_etairrotus.sql`. Ylläpitäjävaltuutus tarkistetaan jokaisella kutsulla. Laitelistassa ja muutoslokissa ei näytetä tai tallenneta parituskoodia eikä pysyvää laitetunnistetta. Testattiin koodit, yhden ja kaikkien laitteiden etäkatkaisut, parituksen palautus, valtuutukset ja vanhentuminen tuotantotietoja muuttamatta: testit peruttiin transaktiossa ja laite- ja kooditaulujen sisältö varmennettiin muuttumattomaksi.
