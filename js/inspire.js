// Inspiration für neue Reisen: kuratierte Ziele (Anreise ab Deutschland), Filter und Klima vom Vorjahr.
// fly = alter Richtwert (nicht mehr angezeigt; Flugzeiten werden ab Hamburg berechnet), car = gut mit Auto/Bahn erreichbar.
// best = beste Reisemonate (1–12), budget 1–3 (€ bis €€€), wiki = deutscher Wikipedia-Artikel (für das Foto).
const D = (id, name, country, ll, tags, best, fly, budget, pitch, hi, wiki, car = false) => ({ id, name, country, ll, tags, best, fly, budget, pitch, hi, wiki: wiki || name, car });
const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
export const DESTS = [
  // Inseln & Strand
  D('teneriffa', 'Teneriffa', 'Spanien · Kanaren', [28.29, -16.63], ['beach', 'island', 'wintersun', 'hike', 'nature'], ALL, 4.5, 2, 'Frühling das ganze Jahr: schwarze und goldene Strände, Lorbeerwälder und der Teide, Spaniens höchster Berg.', ['Teide-Nationalpark bei Sonnenuntergang', 'Anaga-Gebirge wandern', 'Wale beobachten vor Los Gigantes']),
  D('grancanaria', 'Gran Canaria', 'Spanien · Kanaren', [27.96, -15.59], ['beach', 'island', 'wintersun', 'hike', 'city'], ALL, 4.5, 2, 'Ein Miniaturkontinent: die Dünen von Maspalomas, grüne Schluchten im Norden und das lebendige Las Palmas.', ['Dünen von Maspalomas', 'Roque Nublo', 'Altstadt Vegueta in Las Palmas']),
  D('lanzarote', 'Lanzarote', 'Spanien · Kanaren', [29.04, -13.63], ['beach', 'island', 'wintersun', 'nature', 'culture'], ALL, 4.5, 2, 'Vulkanlandschaften wie vom Mond und die Kunst von César Manrique – ruhiger als die Nachbarinseln.', ['Timanfaya-Nationalpark', 'Jameos del Agua', 'Strände von Papagayo']),
  D('lapalma', 'La Palma', 'Spanien · Kanaren', [28.68, -17.86], ['island', 'hike', 'nature', 'wintersun'], ALL, 5, 2, 'Die grüne Wanderinsel: Kraterwanderungen, Lorbeerwald und einer der besten Sternenhimmel Europas.', ['Caldera de Taburiente', 'Ruta de los Volcanes', 'Sterne beobachten am Roque de los Muchachos'], 'La Palma'),
  D('madeira', 'Madeira', 'Portugal', [32.75, -16.96], ['island', 'hike', 'nature', 'wintersun'], ALL, 4, 2, 'Blumeninsel im Atlantik mit spektakulären Levada-Wanderungen entlang alter Wasserkanäle.', ['Levada das 25 Fontes', 'Pico do Arieiro – Pico Ruivo', 'Funchal mit Markthalle']),
  D('azoren', 'Azoren', 'Portugal', [37.78, -25.5], ['island', 'nature', 'hike'], [5, 6, 7, 8, 9], 4.5, 2, 'Kraterseen, heiße Quellen und Wale mitten im Atlantik – Natur pur ohne Massentourismus.', ['Sete Cidades auf São Miguel', 'Baden in den Thermalquellen von Furnas', 'Walbeobachtung']),
  D('mallorca', 'Mallorca', 'Spanien · Balearen', [39.62, 2.98], ['beach', 'island', 'hike', 'food', 'roadtrip'], [4, 5, 6, 7, 8, 9, 10], 2, 2, 'Viel mehr als Ballermann: Buchten mit türkisem Wasser, Bergdörfer in der Tramuntana und Palma.', ['Serra de Tramuntana', 'Calós des Moro', 'Altstadt und Kathedrale von Palma']),
  D('menorca', 'Menorca', 'Spanien · Balearen', [39.95, 4.11], ['beach', 'island', 'nature'], [5, 6, 7, 8, 9, 10], 2.2, 2, 'Die ruhige Schwester Mallorcas mit naturbelassenen Buchten und dem Küstenwanderweg Camí de Cavalls.', ['Cala Macarella', 'Camí de Cavalls', 'Ciutadella']),
  D('sardinien', 'Sardinien', 'Italien', [40.12, 9.01], ['beach', 'island', 'roadtrip', 'food'], [5, 6, 7, 8, 9, 10], 2, 2, 'Karibikfarbenes Wasser, wilde Berge und eine ganz eigene Küche.', ['Costa Smeralda', 'Golf von Orosei', 'Su Nuraxi in Barumini']),
  D('sizilien', 'Sizilien', 'Italien', [37.6, 14.02], ['beach', 'island', 'culture', 'food', 'roadtrip'], [4, 5, 6, 9, 10], 2.5, 2, 'Ätna, griechische Tempel, barocke Städte und die beste Granita der Welt.', ['Ätna', 'Tal der Tempel in Agrigent', 'Taormina und Syrakus']),
  D('korsika', 'Korsika', 'Frankreich', [42.04, 9.01], ['beach', 'island', 'hike', 'nature', 'roadtrip'], [5, 6, 9], 1.8, 3, 'Ein Gebirge im Meer: rote Felsen, einsame Buchten und einer der schönsten Fernwanderwege Europas.', ['Calanche von Piana', 'Bonifacio', 'Wandern auf dem GR 20'], 'Korsika', true),
  D('kreta', 'Kreta', 'Griechenland', [35.24, 24.81], ['beach', 'island', 'culture', 'hike', 'food'], [4, 5, 6, 9, 10], 3, 2, 'Griechenlands größte Insel: Schluchten, Palmenstrände, minoische Paläste und herzliche Tavernen.', ['Samaria-Schlucht', 'Balos und Elafonisi', 'Palast von Knossos']),
  D('rhodos', 'Rhodos', 'Griechenland', [36.43, 28.22], ['beach', 'island', 'culture'], [4, 5, 6, 9, 10], 3.2, 2, 'Sonneninsel mit mittelalterlicher Altstadt der Johanniter und dem weißen Lindos.', ['Altstadt von Rhodos', 'Akropolis von Lindos', 'Anthony-Quinn-Bucht']),
  D('naxos', 'Naxos', 'Griechenland · Kykladen', [37.06, 25.47], ['beach', 'island', 'food'], [5, 6, 9, 10], 3.5, 2, 'Lange Sandstrände, Bergdörfer aus Marmor und weniger Trubel als auf den bekannten Kykladen.', ['Portara bei Sonnenuntergang', 'Plaka Beach', 'Bergdorf Apiranthos']),
  D('santorini', 'Santorini', 'Griechenland · Kykladen', [36.4, 25.46], ['island', 'beach', 'culture'], [4, 5, 6, 9, 10], 3.2, 3, 'Weiße Häuser über der Caldera – einer der berühmtesten Sonnenuntergänge der Welt.', ['Oia zum Sonnenuntergang', 'Kraterwanderung Fira–Oia', 'Ausgrabung Akrotiri'], 'Santorin'),
  D('zypern', 'Zypern', 'Zypern', [34.92, 33.0], ['beach', 'island', 'culture', 'wintersun'], [3, 4, 5, 6, 9, 10, 11], 4, 2, 'Lange Badesaison bis in den November, antike Mosaike und Bergdörfer im Troodos.', ['Felsen der Aphrodite', 'Mosaike von Paphos', 'Troodos-Gebirge'], 'Zypern (Insel)'),
  D('malta', 'Malta', 'Malta', [35.9, 14.45], ['island', 'culture', 'beach', 'city'], [3, 4, 5, 6, 9, 10, 11], 2.6, 2, 'Kleine Insel, große Geschichte: Ritterstadt Valletta, Tempel aus der Steinzeit und die Blaue Lagune.', ['Valletta', 'Blaue Lagune auf Comino', 'Mdina']),
  D('algarve', 'Algarve', 'Portugal', [37.09, -8.25], ['beach', 'nature', 'hike'], [4, 5, 6, 9, 10], 3, 2, 'Goldene Felsküste mit Grotten und Buchten – perfekt zum Baden, Wandern und Kajakfahren.', ['Benagil-Höhle', 'Ponta da Piedade', 'Sieben-Täler-Wanderweg']),
  D('dalmatien', 'Dalmatien', 'Kroatien', [43.51, 16.44], ['beach', 'city', 'culture', 'roadtrip'], [5, 6, 9, 10], 1.8, 2, 'Römische Paläste, Inselhüpfen und glasklares Wasser zwischen Split und Dubrovnik.', ['Diokletianpalast in Split', 'Insel Hvar', 'Altstadt von Dubrovnik'], 'Dalmatien', true),
  D('kotor', 'Bucht von Kotor', 'Montenegro', [42.42, 18.77], ['nature', 'culture', 'beach'], [5, 6, 9, 10], 2, 1, 'Fjordartige Bucht mit venezianischen Städtchen – eines der schönsten Panoramen am Mittelmeer.', ['Festung von Kotor', 'Perast', 'Lovćen-Nationalpark'], 'Bucht von Kotor'),
  D('albanien', 'Albanische Riviera', 'Albanien', [39.87, 20.0], ['beach', 'roadtrip', 'culture'], [6, 7, 8, 9], 2.2, 1, 'Türkises Wasser zu kleinen Preisen und das antike Butrint – noch ein Geheimtipp.', ['Ksamil', 'Butrint', 'Gjirokastra'], 'Albanische Riviera'),
  D('antalya', 'Türkische Riviera', 'Türkei', [36.88, 30.7], ['beach', 'culture', 'food'], [4, 5, 6, 9, 10], 3.5, 1, 'Strände, antike Städte und Basare – mit langer Badesaison und guter Küche.', ['Altstadt Kaleiçi in Antalya', 'Antike Stadt Side', 'Lykischer Weg'], 'Türkische Riviera'),
  // Wintersonne & Fernreisen
  D('kapverden', 'Kapverden (Sal)', 'Kap Verde', [16.74, -22.94], ['beach', 'wintersun', 'island'], [1, 2, 3, 4, 5, 6, 10, 11, 12], 6, 2, 'Sonne fast garantiert, Kite- und Surfparadies – entspannt, kreolisch und ohne Zeitverschiebung im Winter.', ['Santa Maria Beach', 'Salinen von Pedra de Lume', 'Kitesurfen am Kite Beach'], 'Sal (Kap Verde)'),
  D('marrakesch', 'Marrakesch', 'Marokko', [31.63, -8.0], ['city', 'culture', 'food'], [3, 4, 5, 10, 11], 3.8, 1, 'Gewürzduft, Riads und der Platz Djemaa el Fna – Orient nur ein paar Flugstunden entfernt.', ['Djemaa el Fna am Abend', 'Jardin Majorelle', 'Ausflug ins Atlasgebirge']),
  D('hurghada', 'Rotes Meer', 'Ägypten', [27.26, 33.81], ['beach', 'wintersun', 'culture'], [1, 2, 3, 4, 10, 11, 12], 4.5, 1, 'Korallenriffe direkt vor dem Strand und im Winter verlässlich warm – plus Ausflug nach Luxor.', ['Schnorcheln am Riff', 'Giftun-Inseln', 'Tagesausflug nach Luxor'], 'Hurghada'),
  D('dubai', 'Dubai', 'Vereinigte Arabische Emirate', [25.2, 55.27], ['city', 'beach', 'wintersun'], [11, 12, 1, 2, 3], 6, 3, 'Wüste, Wolkenkratzer und Strand im Winter – eine Stadt der Superlative.', ['Burj Khalifa', 'Wüstensafari', 'Altstadt Al Fahidi']),
  D('malediven', 'Malediven', 'Malediven', [3.2, 73.22], ['beach', 'island', 'wintersun'], [12, 1, 2, 3, 4], 10, 3, 'Atolle mit Bilderbuch-Lagunen, Mantas und Walhaien – der Inbegriff von Inselurlaub.', ['Schnorcheln am Hausriff', 'Mantas und Walhaie', 'Local Islands entdecken']),
  D('krabi', 'Krabi', 'Thailand', [8.09, 98.91], ['beach', 'island', 'nature', 'food', 'wintersun'], [11, 12, 1, 2, 3, 4], 13, 2, 'Kalksteinfelsen im Meer, Inselhüpfen mit dem Longtail-Boot und Thai-Streetfood.', ['Railay Beach', 'Phi-Phi-Inseln', 'Vier-Inseln-Tour'], 'Krabi (Provinz)'),
  D('bali', 'Bali', 'Indonesien', [-8.41, 115.19], ['beach', 'island', 'culture', 'nature', 'food'], [5, 6, 7, 8, 9], 16, 2, 'Reisterrassen, Tempel, Surfstrände und Yoga – die Insel der Götter.', ['Reisterrassen von Tegallalang', 'Tempel Uluwatu', 'Ubud']),
  D('mauritius', 'Mauritius', 'Mauritius', [-20.25, 57.55], ['beach', 'island', 'nature'], [5, 6, 7, 8, 9, 10, 11, 12], 11.5, 3, 'Lagunen, Zuckerrohrfelder und ein bunter Kulturmix im Indischen Ozean.', ['Le Morne', 'Chamarel – Erde der sieben Farben', 'Île aux Cerfs']),
  D('puntacana', 'Punta Cana', 'Dominikanische Republik', [18.58, -68.4], ['beach', 'wintersun'], [12, 1, 2, 3, 4], 10, 2, 'Palmenstrände wie aus dem Prospekt und Merengue – Karibik zum Entspannen.', ['Playa Bávaro', 'Isla Saona', 'Hoyo Azul']),
  D('yucatan', 'Yucatán', 'Mexiko', [20.68, -88.57], ['beach', 'culture', 'nature', 'roadtrip', 'wintersun'], [12, 1, 2, 3, 4], 11.5, 2, 'Maya-Pyramiden, Cenoten zum Baden und karibische Strände an der Riviera Maya.', ['Chichén Itzá', 'Cenoten schwimmen', 'Tulum'], 'Halbinsel Yucatán'),
  D('newyork', 'New York', 'USA', [40.71, -74.0], ['city', 'culture', 'food'], [4, 5, 6, 9, 10, 12], 8.5, 3, 'Die Stadt, die niemals schläft – Skyline, Museen, Broadway und Bagels.', ['Central Park', 'Brooklyn Bridge zu Fuß', 'Top of the Rock'], 'New York City'),
  // Städte
  D('lissabon', 'Lissabon', 'Portugal', [38.72, -9.14], ['city', 'culture', 'food'], [3, 4, 5, 6, 9, 10], 3, 2, 'Sieben Hügel, gelbe Straßenbahnen, Fado und Pastéis de Nata – mit Strand vor der Tür.', ['Alfama und Tram 28', 'Belém', 'Ausflug nach Sintra']),
  D('porto', 'Porto', 'Portugal', [41.15, -8.61], ['city', 'food', 'culture'], [5, 6, 7, 8, 9], 2.5, 1, 'Bunte Häuser am Douro, Portweinkeller und Kacheln, wohin man schaut.', ['Ribeira', 'Portweinkeller in Gaia', 'Ausflug ins Douro-Tal']),
  D('barcelona', 'Barcelona', 'Spanien', [41.39, 2.17], ['city', 'beach', 'culture', 'food', 'nightlife'], [4, 5, 6, 9, 10], 2, 2, 'Gaudí, Tapas und Strand – Großstadt und Mittelmeer in einem.', ['Sagrada Família', 'Park Güell', 'El Born und Barceloneta']),
  D('valencia', 'Valencia', 'Spanien', [39.47, -0.38], ['city', 'beach', 'food'], [3, 4, 5, 6, 9, 10], 2.3, 2, 'Futuristische Architektur, lange Stadtstrände und die Heimat der Paella.', ['Stadt der Künste und Wissenschaften', 'Turia-Park mit dem Rad', 'Paella an der Malvarrosa']),
  D('sevilla', 'Sevilla', 'Spanien', [37.39, -5.98], ['city', 'culture', 'food'], [3, 4, 5, 10, 11], 2.8, 2, 'Flamenco, Orangenbäume und maurische Paläste – Andalusien in seiner schönsten Form.', ['Real Alcázar', 'Plaza de España', 'Tapas in Triana']),
  D('rom', 'Rom', 'Italien', [41.9, 12.5], ['city', 'culture', 'food'], [4, 5, 6, 9, 10], 1.8, 2, 'Die Ewige Stadt: Kolosseum, Trevi-Brunnen und Pasta in Trastevere.', ['Kolosseum und Forum Romanum', 'Vatikan', 'Abends in Trastevere']),
  D('florenz', 'Florenz & Toskana', 'Italien', [43.77, 11.26], ['city', 'culture', 'food', 'roadtrip'], [4, 5, 6, 9, 10], 1.5, 3, 'Renaissance-Kunst in Florenz, Zypressenalleen und Weingüter auf dem Land.', ['Uffizien und Dom', 'Val d’Orcia', 'Siena und San Gimignano'], 'Toskana', true),
  D('neapel', 'Neapel & Amalfiküste', 'Italien', [40.85, 14.27], ['city', 'culture', 'food', 'beach'], [4, 5, 6, 9, 10], 2, 2, 'Die echte Pizza, Pompeji und die Steilküste von Amalfi.', ['Pizza in der Altstadt', 'Pompeji und Vesuv', 'Positano'], 'Amalfiküste'),
  D('paris', 'Paris', 'Frankreich', [48.86, 2.35], ['city', 'culture', 'food'], [4, 5, 6, 9, 10], 1.2, 3, 'Eiffelturm, Croissants und Museen von Weltrang – mit dem ICE in wenigen Stunden erreichbar.', ['Montmartre', 'Louvre oder Musée d’Orsay', 'Picknick an der Seine'], 'Paris', true),
  D('london', 'London', 'Großbritannien', [51.51, -0.13], ['city', 'culture', 'nightlife'], [5, 6, 7, 8, 9, 12], 1.5, 3, 'Weltstadt mit kostenlosen Museen, Märkten und Musicals.', ['British Museum', 'Camden und Borough Market', 'Musical im West End']),
  D('amsterdam', 'Amsterdam', 'Niederlande', [52.37, 4.9], ['city', 'culture'], [4, 5, 6, 7, 8, 9], 1.1, 3, 'Grachten, Fahrräder und Tulpen – entspannt mit der Bahn erreichbar.', ['Grachtenfahrt', 'Rijksmuseum', 'Keukenhof im April'], 'Amsterdam', true),
  D('kopenhagen', 'Kopenhagen', 'Dänemark', [55.68, 12.57], ['city', 'food', 'culture'], [5, 6, 7, 8, 9], 1.3, 3, 'Hygge, Design und Hafenbaden – eine der lebenswertesten Städte der Welt.', ['Nyhavn', 'Tivoli', 'Baden im Hafen'], 'Kopenhagen', true),
  D('prag', 'Prag', 'Tschechien', [50.08, 14.44], ['city', 'culture'], [4, 5, 6, 9, 10, 12], 1, 1, 'Die Goldene Stadt: Karlsbrücke, Burg und gemütliche Bierkeller.', ['Karlsbrücke am Morgen', 'Prager Burg', 'Weihnachtsmarkt am Altstädter Ring'], 'Prag', true),
  D('wien', 'Wien', 'Österreich', [48.21, 16.37], ['city', 'culture', 'food'], [4, 5, 6, 9, 10, 12], 1.3, 2, 'Kaffeehäuser, Kaiserpaläste und Heurige am Stadtrand.', ['Schloss Schönbrunn', 'Kaffeehaus-Kultur', 'Heurigen in Grinzing'], 'Wien', true),
  D('budapest', 'Budapest', 'Ungarn', [47.5, 19.04], ['city', 'culture', 'nightlife'], [4, 5, 6, 9, 10, 12], 1.5, 1, 'Thermalbäder, Ruinenbars und die Donau zwischen Buda und Pest.', ['Széchenyi-Bad', 'Fischerbastei', 'Ruinenbars im jüdischen Viertel'], 'Budapest', true),
  D('edinburgh', 'Edinburgh', 'Schottland', [55.95, -3.19], ['city', 'culture'], [5, 6, 7, 8, 9], 2, 3, 'Burg auf dem Vulkanfelsen, Whisky und im August das größte Kulturfestival der Welt.', ['Edinburgh Castle', 'Arthur’s Seat', 'Fringe Festival im August']),
  D('istanbul', 'Istanbul', 'Türkei', [41.01, 28.98], ['city', 'culture', 'food'], [4, 5, 6, 9, 10], 3, 1, 'Zwischen Europa und Asien: Moscheen, Basare und Fährfahrten über den Bosporus.', ['Hagia Sophia', 'Großer Basar', 'Fähre über den Bosporus']),
  // Natur & Norden
  D('island', 'Island', 'Island', [64.96, -19.02], ['nature', 'roadtrip', 'hike', 'winter'], [2, 3, 6, 7, 8, 9], 3.8, 3, 'Wasserfälle, Gletscher, Geysire – im Sommer Mitternachtssonne, im Winter Polarlichter.', ['Ringstraße', 'Gletscherlagune Jökulsárlón', 'Polarlichter von September bis März']),
  D('lofoten', 'Lofoten', 'Norwegen', [68.21, 13.95], ['nature', 'hike', 'island', 'winter'], [2, 3, 6, 7, 8], 4.5, 3, 'Rote Fischerhütten vor steilen Bergen – im Sommer zum Wandern, im Winter für Polarlichter.', ['Reinebringen', 'Strand von Haukland', 'Fischerdorf Å']),
  D('tromsoe', 'Tromsø', 'Norwegen', [69.65, 18.96], ['winter', 'nature', 'city'], [11, 12, 1, 2, 3], 4.5, 3, 'Das Tor zur Arktis: Polarlichter, Hundeschlitten und Wale im Fjord.', ['Polarlicht-Tour', 'Hundeschlitten fahren', 'Fjellheisen-Seilbahn'], 'Tromsø'),
  D('lappland', 'Lappland', 'Finnland', [66.5, 25.73], ['winter', 'nature'], [12, 1, 2, 3], 3, 3, 'Verschneite Wälder, Rentiere und Nordlichter – Winterzauber pur.', ['Polarlichter', 'Husky- und Rentiersafari', 'Weihnachtsmann-Dorf in Rovaniemi'], 'Rovaniemi'),
  D('highlands', 'Schottische Highlands', 'Schottland', [57.12, -4.71], ['nature', 'roadtrip', 'hike'], [5, 6, 7, 8, 9], 2, 3, 'Einsame Täler, Burgen und Lochs – mit dem Mietwagen auf die Isle of Skye.', ['Isle of Skye', 'Glencoe', 'Loch Ness und Eilean Donan']),
  D('irland', 'Irlands Westküste', 'Irland', [53.0, -9.4], ['nature', 'roadtrip', 'hike'], [5, 6, 7, 8, 9], 2, 2, 'Klippen, grüne Hügel und Pubs mit Livemusik entlang des Wild Atlantic Way.', ['Cliffs of Moher', 'Connemara', 'Ring of Kerry'], 'Wild Atlantic Way'),
  D('dolomiten', 'Dolomiten', 'Italien', [46.41, 11.84], ['nature', 'hike', 'winter', 'roadtrip'], [1, 2, 3, 6, 7, 8, 9, 12], 0, 2, 'Bleiche Felstürme über Almwiesen – im Sommer Wandern, im Winter Skifahren. Gut mit dem Auto erreichbar.', ['Drei Zinnen', 'Seceda', 'Pragser Wildsee'], 'Dolomiten', true),
  D('slowenien', 'Slowenien', 'Slowenien', [46.36, 14.09], ['nature', 'hike', 'roadtrip'], [5, 6, 7, 8, 9], 0, 1, 'Kleines Land mit großer Natur: Bleder See, Julische Alpen und smaragdgrüne Soča.', ['Bleder See', 'Soča-Tal', 'Höhlen von Postojna'], 'Bleder See', true),
  D('cinqueterre', 'Cinque Terre', 'Italien', [44.13, 9.71], ['hike', 'beach', 'food'], [4, 5, 6, 9, 10], 1.5, 2, 'Fünf bunte Dörfer an der Steilküste, verbunden durch Wanderwege mit Meerblick.', ['Vernazza', 'Wanderweg Sentiero Azzurro', 'Manarola zum Sonnenuntergang'], 'Cinque Terre', true),
  D('provence', 'Provence', 'Frankreich', [43.93, 5.05], ['roadtrip', 'food', 'nature', 'culture'], [5, 6, 7, 9], 1.5, 2, 'Lavendelfelder, Wochenmärkte und Dörfer auf Hügeln – Frankreich mit allen Sinnen.', ['Lavendel um Valensole (Juli)', 'Gorges du Verdon', 'Gordes und Roussillon'], 'Provence', true)
];

// Zielflughafen (wo er deutlich vom Mittelpunkt der Region abweicht)
const APT = {
  teneriffa: [28.044, -16.572], grancanaria: [27.932, -15.387], lanzarote: [28.946, -13.605], lapalma: [28.626, -17.756],
  madeira: [32.697, -16.774], azoren: [37.741, -25.698], mallorca: [39.552, 2.739], menorca: [39.863, 4.219],
  sardinien: [40.899, 9.518], sizilien: [37.467, 15.066], korsika: [41.924, 8.803], kreta: [35.339, 25.18],
  rhodos: [36.405, 28.086], zypern: [34.875, 33.625], malta: [35.857, 14.477], algarve: [37.014, -7.966],
  dalmatien: [43.539, 16.298], kotor: [42.405, 18.723], albanien: [39.602, 19.912], antalya: [36.898, 30.8],
  kapverden: [16.741, -22.949], marrakesch: [31.607, -8.036], hurghada: [27.178, 33.799], dubai: [25.253, 55.364],
  malediven: [4.192, 73.529], krabi: [8.099, 98.986], bali: [-8.748, 115.167], mauritius: [-20.43, 57.683],
  puntacana: [18.567, -68.364], yucatan: [21.037, -86.877], newyork: [40.641, -73.778], island: [63.985, -22.605],
  lofoten: [68.491, 16.678], tromsoe: [69.683, 18.919], lappland: [66.565, 25.83], highlands: [57.542, -4.048],
  irland: [52.702, -8.925], dolomiten: [45.505, 12.352], slowenien: [46.224, 14.458], cinqueterre: [43.684, 10.393],
  provence: [43.437, 5.215], florenz: [43.81, 11.205], neapel: [40.886, 14.291], santorini: [36.399, 25.479], naxos: [37.081, 25.368]
};
export const HOME = { name: 'Hamburg', ll: [53.63, 9.988] };
function gc(a, b) {
  const r = x => x * Math.PI / 180, R = 6371;
  const dLa = r(b[0] - a[0]), dLo = r(b[1] - a[1]);
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
// Reine Flugzeit: Strecke mit ca. 800 km/h plus ca. 30 Min. für Start, Steigflug und Landung
export const flightH = d => gc(HOME.ll, APT[d.id] || d.ll) / 800 + 0.5;
// Autofahrt: Straße etwa 25 % länger als die Luftlinie, im Schnitt ca. 90 km/h ohne Pausen
export const driveH = d => gc(HOME.ll, d.ll) * 1.25 / 90;
export const fHours = h => { const q = Math.max(1, Math.round(h * 4)); const H = Math.floor(q / 4), M = (q % 4) * 15; return H ? `${H} Std.${M ? ` ${M} Min.` : ''}` : `${M} Min.`; };

// Ideale Reisedauer in Tagen: wie weit weg (Anreise lohnt sich) und was es dort gibt
export function idealDays(d) {
  const fh = d.car && driveH(d) <= 8 ? 1 : flightH(d);
  const big = ['beach', 'roadtrip', 'nature', 'hike', 'island', 'wintersun'].some(t => d.tags.includes(t));
  const min = Math.max(big ? 4 : 2, fh <= 2.75 ? 2 : fh <= 4 ? 4 : fh <= 6.5 ? 5 : fh <= 9 ? 8 : 10);
  const max = !big ? (fh > 6.5 ? 10 : 6) : d.tags.includes('roadtrip') || d.tags.includes('hike') || fh > 6.5 ? 21 : 14;
  return [min, Math.max(min, max)];
}
export const LENS = [['weekend', 'Wochenende', 3, '2–4 Tage'], ['week', '1 Woche', 7, '5–9 Tage'], ['two', '2 Wochen', 14, '10–16 Tage'], ['long', 'Länger', 21, '3 Wochen und mehr']];
export const daysText = d => { const [a, b] = idealDays(d); return b >= 21 ? `ideal ab ${a} Tagen` : `ideal ${a}–${b} Tage`; };

export const KINDS = [['beach', 'Strand & Meer'], ['city', 'Städte'], ['nature', 'Natur & Wandern'], ['culture', 'Kultur'], ['wintersun', 'Wintersonne'], ['roadtrip', 'Roadtrip'], ['winter', 'Schnee & Polarlicht'], ['food', 'Gutes Essen']];
export const TRAVEL = [['nofly', 'Ohne Flug'], ['short', 'Bis 3 Std. Flug'], ['mid', '3–6 Std. Flug'], ['far', 'Fernreise']];
export const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
export const MONTHS_LONG = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

export function matches(d, f) {
  if (f.month && !d.best.includes(f.month)) return false;
  if (f.kind && !(d.tags.includes(f.kind) || (f.kind === 'nature' && d.tags.includes('hike')))) return false;
  const fh = flightH(d);
  if (f.travel === 'nofly' && !d.car) return false;
  if (f.travel === 'short' && !(fh <= 3)) return false;
  if (f.travel === 'mid' && !(fh > 3 && fh <= 6.5)) return false;
  if (f.travel === 'far' && !(fh > 6.5)) return false;
  if (f.len) { const n = (LENS.find(l => l[0] === f.len) || [])[2]; const [a, b] = idealDays(d); if (n && (n < a || n > b)) return false; }
  if (f.budget && d.budget > f.budget) return false;
  return true;
}
// „Apr–Okt“, „Nov–Apr“, „ganzjährig“, „Apr–Jun, Sep–Okt“
export function bestText(best) {
  if (best.length >= 12) return 'ganzjährig';
  const on = m => best.includes(((m - 1 + 12) % 12) + 1);
  const runs = [];
  for (let m = 1; m <= 12; m++) {
    if (!on(m) || on(m - 1)) continue;
    let e = m; while (on(e + 1) && e - m < 11) e++;
    runs.push([m, ((e - 1) % 12) + 1]);
  }
  return runs.map(([a, b]) => a === b ? MONTHS[a - 1] : `${MONTHS[a - 1]}–${MONTHS[b - 1]}`).join(', ');
}
export function travelText(d) {
  const fh = flightH(d), dh = driveH(d);
  const fly = `ab ${HOME.name} ca. ${fHours(fh)} Flug${fh > 7.5 ? ' (meist mit Umstieg, dann länger)' : ''}`;
  if (d.car && dh <= 9) return `ab ${HOME.name} ca. ${fHours(dh)} mit dem Auto · oder ${fHours(fh)} Flug`;
  if (d.car) return `${fly} · mit dem Auto ca. ${fHours(dh)}`;
  return fly;
}
export const budgetText = n => '€'.repeat(n);

// Wie war das Wetter dort im gewählten Monat zuletzt? (Open-Meteo-Archiv, ein Jahr, ehrlich beschriftet)
export async function lastYearClimate(d, month) {
  const now = new Date();
  let y = now.getFullYear();
  const lastDay = new Date(y, month, 0);
  if (lastDay > new Date(now - 7 * 864e5)) y--;                      // Monat noch nicht (vollständig) im Archiv
  const pad = n => String(n).padStart(2, '0');
  const a = `${y}-${pad(month)}-01`, b = `${y}-${pad(month)}-${pad(new Date(y, month, 0).getDate())}`;
  const key = `rj.clim:${d.id}:${a}`;
  try { const c = JSON.parse(localStorage.getItem(key)); if (c) return c; } catch { /* egal */ }
  const r = await fetch(`https://archive-api.open-meteo.com/v1/archive?latitude=${d.ll[0]}&longitude=${d.ll[1]}&start_date=${a}&end_date=${b}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,sunshine_duration&timezone=auto`);
  if (!r.ok) throw new Error('Klima nicht erreichbar');
  const x = (await r.json()).daily || {};
  const avg = arr => { const v = (arr || []).filter(n => n != null); return v.length ? v.reduce((s, n) => s + n, 0) / v.length : null; };
  const out = { y, max: avg(x.temperature_2m_max), min: avg(x.temperature_2m_min), rainDays: (x.precipitation_sum || []).filter(n => n >= 1).length, sun: avg(x.sunshine_duration) != null ? avg(x.sunshine_duration) / 3600 : null };
  try { localStorage.setItem(key, JSON.stringify(out)); } catch { /* voll */ }
  return out;
}

// Fotos aus Wikipedia (ein Aufruf für alle Ziele, 30 Tage zwischengespeichert)
export async function destImages() {
  try { const c = JSON.parse(localStorage.getItem('rj.dimg')); if (c && Date.now() - c.at < 30 * 864e5) return c.map; } catch { /* egal */ }
  const map = {};
  const titles = [...new Set(DESTS.map(d => d.wiki))];
  for (let i = 0; i < titles.length; i += 50) {
    const u = `https://de.wikipedia.org/w/api.php?format=json&formatversion=2&origin=*&action=query&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=640&pilimit=50&titles=${encodeURIComponent(titles.slice(i, i + 50).join('|'))}`;
    const j = await (await fetch(u)).json();
    const alias = {};
    for (const n of [...(j.query?.normalized || []), ...(j.query?.redirects || [])]) alias[n.to] = [...(alias[n.to] || []), n.from];
    for (const p of j.query?.pages || []) {
      if (!p.thumbnail) continue;
      const names = [p.title, ...(alias[p.title] || [])];
      for (const a of [...names]) names.push(...(alias[a] || []));
      for (const n of names) map[n] = p.thumbnail.source;
    }
  }
  try { localStorage.setItem('rj.dimg', JSON.stringify({ at: Date.now(), map })); } catch { /* voll */ }
  return map;
}
