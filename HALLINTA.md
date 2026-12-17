# SiNG BOX – hallintapaneeli

Avaa verkkosivuston `hallinta.html`. Kirjaudu nykyisillä myyntiraportin ylläpitäjätunnuksilla. Raportti avautuu omassa välilehdessään; siihen kirjaudutaan tarvittaessa erikseen.

## Ensimmäinen versio
- Tuotteiden ja tarjousten lisääminen ja muokkaus, tarjouskohtaiset tuotteet.
- Huoneiden tiedot, perushinnat ja päivä-/kellonaikakohtaiset hinnat.
- Viikkokohtaiset aukioloajat ja poikkeusaukiolot.
- Tuotteet, tarjoukset ja huoneet voidaan poistaa näkyvistä aktiivisuusasetuksella turvallisen historiatiedon säilyttämiseksi. Hinnoittelusäännön ja poikkeuspäivän voi poistaa erillisellä vahvistuksella.
- Yhdistelmätuotteiden ALV-jakoa ja komponentteja ei tässä versiossa luoda/muuteta; olemassa olevan yhdistelmätuotteen perustietoja voi muokata. Nykyinen ostohinnan ALV-laskentalogiikka säilytetään.
- Laitteet: tabletin valinta, uuden kertakäyttökoodin luominen ja parituksen katkaisu.
- Tilaus- ja varauslistat, laitteiden muut asetukset sekä varastonhallinta ovat seuraavia kehitysvaiheita.

## Tietoturva ja tietokanta
Supabase-migraatio `add_singbox_admin_catalog` on asennettu projektiin. `supabase/hallintapaneeli.sql` on toteutuksen lähdekoodi, ei uudelleen ajettava käyttöönottoskripti jo päivitetyssä projektissa. Alkuperäisten 29 public-taulun nimet, skeema, tietosisältö ja RLS-asetukset säilyvät.

Hallintapaneeli käyttää samaa julkaistavaa Supabase-avainta kuin raportti. Salaisia avaimia ei käytetä selaimessa. Julkiset RPC-kääreet ovat SECURITY INVOKER, käyttöoikeus vain authenticated-roolilla. Sisäiset funktiot singbox_management-skeemassa tarkistavat auth.uid():n ja report_admins-valtuutuksen jokaisella kutsulla. Skeemaa ei lisätä API:n exposed schemas -listalle. Muokkaus on rajattu nimenomaisiin tauluihin ja sarakkeisiin: tunnistetta, luontiaikaa tai laskettuja kenttiä ei voi syöttää. Vanhentunut muokkaus estetään. Lokitaulu on RLS-suojattu eikä selainkäyttäjällä ole siihen suoraa lukuoikeutta.

## Varmennus
Tietokantatestit suoritettiin transaktiossa ja peruttiin: ylläpitäjän luku, kaikkien seitsemän kohteen muokkaus, uuden tuotteen luonti, poikkeuspäivän luonti ja poisto, kirjautumattoman ja valtuuttamattoman käyttäjän esto, virheelliset hinnat ja tietoristiriidat. Testitietoja ei jäänyt tauluihin.

## Tablettien paritus ja etäuloskirjaus
Hallintapaneelin Laitteet-osiossa voi valita asiakas- tai henkilökuntatabletin ja luoda 15 minuuttia voimassa olevan kertakäyttökoodin. Koodi luodaan palvelimella satunnaisesti ja näytetään vain luomisikkunassa. Uusi koodi mitätöi saman laitteen aikaisemmat käyttämättömät, vielä voimassa olevat koodit. Se ei itsessään katkaise olemassa olevaa paritusta. Koodin kopioiminen leikepöydälle on käyttäjän valinta.

Kirjaa ulos -toiminto vaihtaa vain valitun tabletin pysyvän laitetunnisteen ja mitätöi sen käyttämättömät koodit. Kirjaa kaikki tabletit ulos vaihtaa kaikkien nykyisten tablettilaitteiden tunnisteet. Molemmat vaativat käyttäjän vahvistuksen. Tilaukset ja muut tiedot säilyvät. Uloskirjatulle laitteelle tarvitaan uusi koodi. Päivitetyt tablettisivut tarkistavat parituksen 15 sekunnin välein ja palattaessa sivulle; yhteysvirhe ei yksin poista paritusta. Palvelin hylkää vanhat tunnisteet heti, mutta offline-laitteita ei voi etätyhjentää eikä vanhan sivuversion käyttöliittymää pakottaa päivittymään. Tablettien etäuloskirjaus ei koske erillisiä Supabase Auth -käyttäjätilejä tai hallintapaneelin kirjautumisia.

Tietokantaan asennetut migraatiot: `add_singbox_admin_device_pairing` ja `add_singbox_admin_revoke_tablet_pairings`. Lähdekoodi `supabase/hallinta_laitteet.sql` ja `supabase/hallinta_etairrotus.sql`. Ylläpitäjävaltuutus tarkistetaan jokaisella kutsulla. Laitelistassa ja muutoslokissa ei näytetä tai tallenneta parituskoodia eikä pysyvää laitetunnistetta. Testattiin koodit, yhden ja kaikkien laitteiden etäkatkaisut, parituksen palautus, valtuutukset ja vanhentuminen tuotantotietoja muuttamatta: testit peruttiin transaktiossa ja laite- ja kooditaulujen sisältö varmennettiin muuttumattomaksi.

## Työvuorot ja työntekijät

Hallintapaneelin Työvuorot ja työntekijät -osiossa työnantaja lisää työntekijän nimen ja sähköpostin, kopioi henkilökohtaisen kertakäyttökutsun ja lähettää sen itse työntekijälle. Kutsu vanhenee seitsemässä päivässä; työntekijä avaa tyovuorot.html-sivun, syöttää kutsuun liittyvän sähköpostin ja koodin sekä valitsee oman salasanansa. Koodin hallussapito on aktivoinnin sähköpostiosoitteen vahvistus. Käytä yksityistä jakelukanavaa. Olemassa oleva Auth-käyttäjä voi liittää kutsun kirjautumalla omalla tunnuksellaan. Kirjautunut työntekijä voi vaihtaa salasanansa; unohtuneen salasanan palautus ja automaattiset sähköpostit eivät vielä kuulu versioon.

Luo suunnittelujakso (oletus 14 päivää, sallittu 1–42) ja toiveiden määräaika. Työntekijät voivat ilmoittaa käytettävyyden, toivotun vuoron, esteen, kellonajat ja huomautuksen. Työnantaja näkee toiveet kalenterissa, lisää vuorot ja julkaisee valmiin listan. Julkaisun jälkeen luonnosmuutokset eivät näy työntekijälle ennen uutta julkaisua. Työntekijä näkee vain omat toiveensa ja omat julkaistut vuoronsa. Yön yli jatkuvat työvuorot ovat mahdollisia; vuorojen päällekkäisyys estetään. Palkanlaskenta, toteutuneiden tuntien kirjaaminen ja työaikalain/TES:n automaattinen valvonta eivät sisälly versioon.

Tietokannan migraatiot: add_singbox_workforce_shift_planner (supabase/tyovuorot.sql), add_singbox_workforce_atomic_preferences (supabase/tyovuorotoiveet_batch.sql). Viisi RLS-suojattua taulua yksityisessä singbox_workforce-skeemassa; selain ei voi lukea niitä suoraan. RPC-kääreet tarkistavat ylläpitäjän tai oman työntekijätunnuksen jokaisella kutsulla. Julkaistu lista tallennetaan erillisenä kopiona. Kutsun hajautusarvo, ei itse koodi, tallennetaan tietokantaan. Aktivointi hoidetaan singbox-worker-activate Edge Functionissa, joka tarkistaa kertakäyttökutsun ja käyttää palvelinavainta vain palvelimella. Lähdekoodi supabase/functions/singbox-worker-activate/index.ts.

Tietokantatestit tehtiin peruttavassa transaktiossa: käyttöoikeudet, kutsu ja liittäminen, toiveet ja atominen tallennus, epäonnistunut tallennus, päällekkäiset vuorot, julkaiseminen ja uudelleenjulkaiseminen, yksityisyys, käytöstä poistaminen. Testityöntekijöitä, toiveita tai vuoroja ei jäänyt. Oikean työntekijän kutsun ja kirjautumisen koko polku testataan ensimmäisen käyttöönoton yhteydessä.

## Lisätyö, työhistoria ja pyhäpäivät

Työntekijä ilmoittaa jo päättyneen työvuoron ulkopuolisen lisätyön (päivä, alku, loppu ja valinnainen lisätieto). Julkaistuun työvuoroon tai odottavaan/vahvistettuun lisätyöhön päällekkäistä ilmoitusta ei hyväksytä. Työnantajan Lisätyöt-välilehdessä voi hyväksyä tai hylätä ilmoituksen; työntekijä voi perua odottavan ilmoituksen. Hyväksynnän voi perua perustelulla. Vahvistettu lisätyö näkyy omana merkintänään työvuorojakson kalenterissa ja työntekijän omissa vuoroissa; jos päivä ei kuulu mihinkään suunnittelujaksoon, se näkyy silti työhistoriassa. Julkaisun tekeminen tai uusiminen ei muuta lisätyöilmoituksia. Työhistoriassa näkyvät menneet julkaistut vuorot ja kaikki omat lisätyöilmoitukset, kuukausisuodatin ja erilliset tuntisummat. Menneet suunnitellut vuorot eivät ole erikseen toteutuneiksi vahvistettuja.

Tietokantamigraatio add_singbox_extra_work_approval (supabase/lisatyot.sql): yksityinen RLS-suojattu extra_work-taulu, omistajuus- ja ylläpitäjätarkistukset sekä päällekkäisyyden esto työntekijäkohtaisella transaktiolukolla. Päätösten tilamuutokset kirjataan ylläpitäjän muutoslokiin. Ei suoria selainroolien tauluoikeuksia. Hyväksytyt lisätyöt luetaan erillisinä tietueina, ei kopioida työvuoroluonnokseen.

Kalenterin oranssi väri merkitsee sunnuntaita, Suomen kirkollista juhlapäivää, itsenäisyyspäivää tai vapunpäivää. Liikkuvat päivät lasketaan vuosittain. Kyseessä on suunnittelun kalenterimerkintä, ei työehtosopimuksen mukainen palkkalaskelma; aattolisät ja muut tuntikohtaiset korvaukset eivät sisälly merkintään.


## Lahjakortit – esikatselu

Hallinta > Lahjakortit: luo euromääräinen tai karaoketunteina määritelty testikortti, kopioi koodi heti ja seuraa saldoa, tilaa ja historiaa. Koko koodi näytetään vain luotaessa; tietokannassa on vain SHA-256-tiiviste ja viimeiset neljä merkkiä. Hallintatoiminnot edellyttävät report_admins-oikeutta. Testikäytössä kortti voidaan mitätöidä syyllä.

Varaussivulla koodi voidaan testata maksuvaiheessa. Onnistuneen maksun simulaatio vähentää testisaldoa tietokantatransaktiossa ja kirjaa tapahtuman. Euromääräisellä kortilla voidaan kattaa osa summasta; tuntikortti kattaa valitut ensimmäiset tunnit. Epäonnistuneen maksun simulaatio ei vähennä saldoa. Toistuva sama lunastuspyyntö on idempotentti. Testikortteja ei voi käyttää oikeaan varaukseen eikä testitapahtuma ole kirjanpitotapahtuma.

Ennen tuotantokäyttöä: todellinen myynnin maksuvahvistus ja kuitti, lahjakortin ehdot ja ALV-/kirjanpitokäsittely, palvelimella laskettava hinta, huoneen varaaminen sekä lahjakortin lunastuksen ja maksun vahvistuksen atominen kytkentä. Testitaulun is_test-rajoitusta ei tule poistaa ilman erillistä tuotantototeutusta. Julkinen testipalvelu on poistettava tai suljettava ennen varsinaista käyttöönottoa.
