// Owner-approved hoodie portraits for the Props surfaces (1024px WebP made from the original 1024px PNG exports).
// One row per player: official NBA ID, ESPN ID, team on the hoodie, art hash. Jokić, Curry and Reaves keep their own files.
// Exact IDs only, never names. A wrong ID, a conflicting ID or a changed team falls back to the previous picture.
const SURFACES = new Set(['beginner-card', 'pro-mobile-card', 'pro-desktop-row', 'props-top50', 'props-drawer']);
export const HOODIE_ROWS = Object.freeze([
  ['201142', '3202', 'HOU', 'a152140b63d1f3b1'], // Kevin Durant
  ['201572', '3448', 'LAC', '23bb843b7f34024a'], // Brook Lopez
  ['201935', '3992', 'CLE', 'faa373a1aa0aa32b'], // James Harden
  ['201950', '3995', 'POR', 'b3d8255a17f057fb'], // Jrue Holiday
  ['202331', '4251', 'BOS', '8be34ad3d809f4ce'], // Paul George
  ['202681', '6442', 'DAL', '5c228143424bf850'], // Kyrie Irving
  ['202691', '6475', 'MIA', '0ba9a1252f918b21'], // Klay Thompson
  ['202695', '6450', 'TOR', 'c3b0156f2fb1ce64'], // Kawhi Leonard
  ['202699', '6440', 'SAS', '6d42f0f82819d26a'], // Tobias Harris
  ['203076', '6583', 'WAS', 'ff3d230cb0dd5376'], // Anthony Davis
  ['203081', '6606', 'POR', '769cd96a79ad5735'], // Damian Lillard
  ['203110', '6589', 'GSW', '044aa7e72e313b0d'], // Draymond Green
  ['203468', '2490149', 'ATL', 'cff15c5a1e03e342'], // CJ McCollum
  ['203471', '3032979', 'CHA', '0f3cb210086a03da'], // Dennis Schröder
  ['203484', '2581018', 'PHI', '5751068551f0681c'], // Kentavious Caldwell-Pope
  ['203497', '3032976', 'MIN', 'eda1d7f640134100'], // Rudy Gobert
  ['203507', '3032977', 'MIA', '4646008e1c6606c4'], // Giannis Antetokounmpo
  ['203897', '3064440', 'SAC', 'bff8a1e4e8b3ebc5'], // Zach LaVine
  ['203924', '2991070', 'MEM', '5131adbd76b25b98'], // Jerami Grant
  ['203932', '3064290', 'LAC', '1a1e383b476ade60'], // Aaron Gordon
  ['203935', '2990992', 'HOU', '0a9552962d87a876'], // Marcus Smart
  ['203944', '3064514', 'BKN', '0ed676c7f383984a'], // Julius Randle
  ['203952', '3059319', 'MIA', '98eb23a8b5bf5dd9'], // Andrew Wiggins
  ['203954', '3059318', 'PHI', '8f9e06c3edd40ac3'], // Joel Embiid
  ['1626157', '3136195', 'NYK', '2b3602590f8c2188'], // Karl-Anthony Towns
  ['1626162', '3133603', 'IND', '6c956939232456c0'], // Kelly Oubre Jr.
  ['1626164', '3136193', 'PHX', '59083fac812391c6'], // Devin Booker
  ['1626167', '3133628', 'MIL', '2c7dce47ebfde2fb'], // Myles Turner
  ['1626181', '2595516', 'CHI', '95dbef45702c5e58'], // Norman Powell
  ['1627734', '3155942', 'SAC', '279afa8b9672ec7b'], // Domantas Sabonis
  ['1627739', '2991139', 'DEN', 'e1deed9481d248d0'], // Kris Dunn
  ['1627742', '3913176', 'LAC', '73111a87567a0dce'], // Brandon Ingram
  ['1627749', '3907497', 'PHX', 'd203e294e3bb4a1a'], // Dejounte Murray
  ['1627750', '3936299', 'DEN', '4363331883baba19'], // Jamal Murray
  ['1627751', '3134908', 'TOR', '230325e8d7f82593'], // Jakob Poeltl
  ['1627759', '3917376', 'PHI', '88f97ad518371d57'], // Jaylen Brown
  ['1627783', '3149673', 'IND', '83d97918e2f5c07a'], // Pascal Siakam
  ['1627826', '4017837', 'IND', '4728999108cd123c'], // Ivica Zubac
  ['1627832', '2991230', 'HOU', '207d718eb78d090b'], // Fred VanVleet
  ['1627884', '3936099', 'DEN', '07082624cbcb79ef'], // Derrick Jones Jr.
  ['1628368', '4066259', 'SAS', 'b61a1424c4f4e021'], // De'Aaron Fox
  ['1628369', '4065648', 'BOS', '0415406da70748bd'], // Jayson Tatum
  ['1628374', '4066336', 'UTA', '4b2402e1744c68ed'], // Lauri Markkanen
  ['1628378', '3908809', 'CLE', 'bb29040cc4e3c460'], // Donovan Mitchell
  ['1628381', '3908845', 'DET', 'fa195859c94c019d'], // John Collins
  ['1628384', '3934719', 'NYK', 'dacd49159c14747a'], // OG Anunoby
  ['1628386', '4066328', 'CLE', 'f60c67c8e0cf2d78'], // Jarrett Allen
  ['1628389', '4066261', 'MIA', '80497975c399f100'], // Bam Adebayo
  ['1628392', '4222252', 'OKC', '012b07c1b44933f1'], // Isaiah Hartenstein
  ['1628398', '3134907', 'MIL', '14f7e13fb10e1082'], // Kyle Kuzma
  ['1628401', '3078576', 'BOS', 'b7b27ade8096091e'], // Derrick White
  ['1628404', '3062679', 'NYK', 'cd8d5d50a3d8d0eb'], // Josh Hart
  ['1628415', '3155526', 'PHX', '42bdc93e2b68af74'], // Dillon Brooks
  ['1628960', '3135045', 'CHA', '8ce8a211a830658f'], // Grayson Allen
  ['1628969', '3147657', 'NYK', '1db03a87b7231f03'], // Mikal Bridges
  ['1628970', '4066383', 'PHX', '3499e5dc19aaaa1c'], // Miles Bridges
  ['1628973', '3934672', 'NYK', '1f8464be7563c089'], // Jalen Brunson
  ['1628976', '4277847', 'ORL', '5f72bdf05d253b53'], // Wendell Carter Jr.
  ['1628983', '4278073', 'OKC', '6ed168b0a3d9abd9'], // Shai Gilgeous-Alexander
  ['1628989', '4066372', 'DET', 'ad035429e24c7e06'], // Kevin Huerter
  ['1628997', '3138160', 'DAL', '8660aeaca26560b2'], // Caleb Martin
  ['1629001', '4066436', 'GSW', '7c732f1e1a4d6c58'], // De'Anthony Melton
  ['1629008', '4278104', 'NOP', 'b1f4033632712fca'], // Michael Porter Jr.
  ['1629013', '3914044', 'NYK', '6a0371fc8499a8ba'], // Landry Shamet
  ['1629014', '4351851', 'PHI', '472b1553fe2e639d'], // Anfernee Simons
  ['1629023', '4278078', 'DAL', 'b273347f90acc268'], // P.J. Washington
  ['1629026', '3133626', 'OKC', '689e0ad8d9cedcc8'], // Kenrich Williams
  ['1629027', '4277905', 'WAS', '82ae1555a5afb008'], // Trae Young
  ['1629029', '3945274', 'LAL', '051b45870925abcf'], // Luka Dončić
  ['1629060', '4066648', 'DEN', '7432f1712a06b26d'], // Rui Hachimura
  ['1629130', '3157465', 'DET', '358c14cc2ebdd328'], // Duncan Robinson
  ['1629614', '4395712', 'IND', '76313cef3b59548b'], // Andrew Nembhard
  ['1629622', '4065778', 'LAC', '97542d11ae9e80ad'], // Max Strus
  ['1629627', '4395628', 'NOP', '340c8191e24e0397'], // Zion Williamson
  ['1629628', '4395625', 'TOR', 'bd603c286ac31784'], // RJ Barrett
  ['1629630', '4279888', 'POR', '5e5be5957d72e715'], // Ja Morant
  ['1629631', '4065732', 'SAC', '88af8fd55d37f1a6'], // De'Andre Hunter
  ['1629632', '4395651', 'CHA', '33cdef5b128b4c26'], // Coby White
  ['1629636', '4396907', 'LAC', 'a816b27bf292fae0'], // Darius Garland
  ['1629637', '4397077', 'UTA', 'f7ad333df3f19637'], // Jaxson Hayes
  ['1629638', '4278039', 'ATL', 'ae3d431dc202e6e8'], // Nickeil Alexander-Walker
  ['1629639', '4395725', 'MIL', '2ea2b1935f5e5ac4'], // Tyler Herro
  ['1629640', '4395723', 'SAS', '46a43ca0279894dc'], // Keldon Johnson
  ['1629652', '4397020', 'ATL', '137c81ec0212e2b4'], // Luguentz Dort
  ['1629655', '4278049', 'DAL', 'f81752972ba37210'], // Daniel Gafford
  ['1629656', '4397014', 'LAL', '4aed2c42578d0bb5'], // Quentin Grimes
  ['1629660', '4065733', 'MEM', '9963904990e81bfe'], // Ty Jerome
  ['1629661', '3138196', 'DEN', '601674784f9c949e'], // Cameron Johnson
  ['1629674', '4397424', 'BOS', 'fdb76df12700d793'], // Neemias Queta
  ['1629675', '4396971', 'CHA', '2e2c6fae1252fecb'], // Naz Reid
  ['1629680', '3907498', 'LAL', 'b8ba333fdc83b962'], // Matisse Thybulle
  ['1629731', '3912848', 'PHI', '90a8ca6c9d6c98b0'], // Dean Wade
  ['1630162', '4594268', 'MIN', 'b4a406e473115000'], // Anthony Edwards
  ['1630163', '4432816', 'MIN', '0e15178c6ab17a69'], // LaMelo Ball
  ['1630166', '4683021', 'POR', '3d855b5a98379172'], // Deni Avdija
  ['1630168', '4431680', 'ATL', '34a28d9df90b00fd'], // Onyeka Okongwu
  ['1630169', '4396993', 'IND', 'db9f5fe100eb8227'], // Tyrese Haliburton
  ['1630170', '4395630', 'SAS', '09bb8203783391c0'], // Devin Vassell
  ['1630171', '4432822', 'CHI', '6a91863a2ca8270d'], // Isaac Okoro
  ['1630173', '4431679', 'SAC', 'eaf3897673759141'], // Precious Achiuwa
  ['1630174', '4396909', 'IND', '62cc3eb7b7488f35'], // Aaron Nesmith
  ['1630178', '4431678', 'PHI', '5ef5e7ed915c7fde'], // Tyrese Maxey
  ['1630180', '4397136', 'NOP', '531ec9f79dff0b10'], // Saddiq Bey
  ['1630183', '4431671', 'MIN', 'a95d448f4a8bc3a5'], // Jaden McDaniels
  ['1630188', '4397189', 'CHI', '2b37fa79711e48d7'], // Jalen Smith
  ['1630193', '4395724', 'TOR', 'cd2ed0343d667ed0'], // Immanuel Quickley
  ['1630194', '4278562', 'DET', 'ac35d366c9b025b3'], // Paul Reed
  ['1630198', '4395702', 'DET', '529daac35ff307ce'], // Isaiah Joe
  ['1630202', '4066354', 'BOS', 'a9af7f7535b5bb6b'], // Payton Pritchard
  ['1630217', '4066320', 'ORL', '02c1e69ac25dff83'], // Desmond Bane
  ['1630224', '4437244', 'NOP', '8bd57edb73d4232e'], // Jalen Green
  ['1630228', '4433247', 'MIN', '2000748d61ba0f9f'], // Jonathan Kuminga
  ['1630230', '4278594', 'DAL', '1d150988b30e08c2'], // Naji Marshall
  ['1630241', '4066757', 'CLE', 'b4893aad6df2c464'], // Sam Merrill
  ['1630245', '4397002', 'MIN', 'db2f4b52b66ef735'], // Ayo Dosunmu
  ['1630529', '4277813', 'NOP', 'f731b4c7cd53c818'], // Herbert Jones
  ['1630530', '4397688', 'BKN', '5ddf526e1ee7f3b2'], // Trey Murphy III
  ['1630532', '4566434', 'ORL', '0edda7d4ce9f238b'], // Franz Wagner
  ['1630533', '4433137', 'LAL', '5ed90f281165270e'], // Ziaire Williams
  ['1630545', '4432847', 'MIN', '8b98ad55dd3cfae3'], // Terrence Shannon Jr
  ['1630549', '4432194', 'BKN', 'dea759399c2608c2'], // Day'Ron Sharpe
  ['1630552', '4701230', 'ATL', '45b6ba247e2d0efd'], // Jalen Johnson
  ['1630558', '4278053', 'MIA', '5280a839e5c4f3eb'], // Davion Mitchell
  ['1630567', '4433134', 'TOR', 'a929c615d4c7d057'], // Scottie Barnes
  ['1630577', '4592479', 'SAS', 'bcafad755881058e'], // Julian Champagnie
  ['1630578', '4871144', 'HOU', '26a748a2a17a395c'], // Alperen Sengun
  ['1630581', '4871145', 'CHI', '8ee339028f9ee74c'], // Josh Giddey
  ['1630591', '4432165', 'ORL', '07a7ec37cf456b46'], // Jalen Suggs
  ['1630595', '4432166', 'DET', '10656c980b62cf22'], // Cade Cunningham
  ['1630596', '4432158', 'CLE', '72d8bf2e3ef27017'], // Evan Mobley
  ['1630598', '4397183', 'ATL', '8c970011a3ee6342'], // Aaron Wiggins
  ['1630700', '4869342', 'ATL', 'b7e50479de4e3806'], // Dyson Daniels
  ['1630703', '4683678', 'POR', '6919b933774b3c60'], // Scoot Henderson
  ['1631094', '4432573', 'ORL', '20e9e65eb83b51c6'], // Paolo Banchero
  ['1631095', '4432639', 'HOU', 'c0ea3210908946ce'], // Jabari Smith Jr.
  ['1631096', '4433255', 'OKC', '84f861f650e0dc02'], // Chet Holmgren
  ['1631099', '4594327', 'SAC', 'a80e24ed8cf9e1ca'], // Keegan Murray
  ['1631106', '4433192', 'HOU', '0e2837628e82e07a'], // Tari Eason
  ['1631114', '4593803', 'OKC', '1ccf526e153daaec'], // Jalen Williams
  ['1631117', '4433136', 'LAL', '823bd9f5318b5df6'], // Walker Kessler
  ['1631128', '4431767', 'DEN', '49b8d9d600d7eba9'], // Christian Braun
  ['1631157', '4591725', 'MIL', '1a226fe4ad9d7201'], // Ryan Rollins
  ['1631170', '4432848', 'MIL', '786e3d597a2b67cb'], // Jaime Jaquez Jr.
  ['1631212', '4576087', 'CLE', '9695971e2502bd69'], // Peyton Watson
  ['1631217', '4433249', 'CHA', '63cf4cee626b2935'], // Moussa Diabaté
  ['1631221', '4278585', 'PHX', '131c349cbb379717'], // Collin Gillespie
  ['1631222', '4592691', 'LAL', '179b25019ae04820'], // Jake LaRavia
  ['1631321', '5081727', 'POR', '13d51fc0494a087b'], // Sidy Cissoko
  ['1641705', '5104157', 'SAS', 'c254b71e7d7f5494'], // Victor Wembanyama
  ['1641706', '4433287', 'CHA', '0e08bbae94d67a1e'], // Brandon Miller
  ['1641708', '4684740', 'HOU', 'e305e2405a8fb7c2'], // Amen Thompson
  ['1641709', '4684742', 'DET', '54de9143a51f8d85'], // Ausar Thompson
  ['1641710', '4712849', 'ORL', 'fd1a60d27af538d8'], // Anthony Black
  ['1641718', '4433627', 'UTA', '42a12b151c77cb0f'], // Keyonte George
  ['1641730', '4712896', 'BKN', '1e9374daa128a78a'], // Noah Clowney
  ['1641731', '5104155', 'WAS', '8408ca78c097c1b7'], // Bilal Coulibaly
  ['1641739', '4431736', 'POR', 'd50a14a7b4e2bb33'], // Toumani Camara
  ['1641764', '4709138', 'GSW', 'f42bcc5286f91d12'], // Brandin Podziemski
  ['1641783', '4702382', 'ORL', 'bcf2d2fe424e3ef7'], // Tristan da Silva
  ['1641796', '4601025', 'MIA', '27356d1beec2eaf8'], // Pelle Larsson
  ['1641824', '4711294', 'CHI', '93bf4453bf73afdd'], // Matas Buzelis
  ['1642258', '5211175', 'DAL', '80d96256404b092f'], // Zaccharie Risacher
  ['1642259', '5160992', 'WAS', '06209a1775e32366'], // Alex Sarr
  ['1642264', '4845367', 'SAS', 'c7e349575d0e85a1'], // Stephon Castle
  ['1642266', '4684272', 'TOR', '01f487c871a8239d'], // Ja'Kobe Walter
  ['1642270', '5105565', 'POR', 'a515e75ab471156e'], // Donovan Clingan
  ['1642272', '4683778', 'OKC', '6e2ef9af708cbd90'], // Jared McCain
  ['1642273', '5174563', 'WAS', '4e5cbccb8ac5de63'], // Kyshawn George
  ['1642276', '5105623', 'MIL', 'd6fccfed31642ae4'], // Kel'el Ware
  ['1642281', '4683747', 'CLE', '962764dca07e5900'], // Jaylon Tyson
  ['1642285', '4433083', 'MEM', '6961e1168fbd905d'], // Cam Spencer
  ['1642345', '4601023', 'PHX', '7b5224f2ecab0afd'], // Oso Ighodaro
  ['1642347', '4432241', 'TOR', 'c9c31c04e7bdbacf'], // Jamal Shead
  ['1642349', '4900671', 'OKC', 'ebd3be1386884029'], // Ajay Mitchell
  ['1642377', '5112087', 'MEM', 'ec73b52f3fbbe4d8'], // Jaylen Wells
  ['1642450', '5107199', 'DET', '407fb541cfd1a916'], // Daniss Jenkins
  ['1642843', '5041939', 'DAL', 'e3cb0ab71f8159e3'], // Cooper Flagg
  ['1642844', '5037871', 'SAS', '0f963fada27701d0'], // Dylan Harper
  ['1642845', '5124612', 'PHI', '0613267183e8a325'], // VJ Edgecombe
  ['1642846', '4873138', 'UTA', '4b5db7e0b71cdf98'], // Ace Bailey
  ['1642847', '5144091', 'NOP', '1595eb887d41ef71'], // Jeremiah Fears
  ['1642849', '5279130', 'BKN', '37a5373bde85957b'], // Nolan Traore
  ['1642852', '4869780', 'NOP', 'f81df2320770559d'], // Derik Queen
  ['1642856', '5175643', 'BKN', '84c69653faf00bfe'], // Egor Dëmin
  ['1642865', '5175737', 'GSW', '2ed3c1ee6bf5febf'], // Yaxel Lendeborg
  ['1642867', '5093267', 'TOR', '2c324a4638505ce6'], // Collin Murray-Boyles
  ['1642874', '5107173', 'BKN', '10419d05376c0042'], // Danny Wolf
  ['1642907', '4903027', 'MEM', 'de03552fda42632c'], // Cedric Coward
  ['1643407', '5142718', 'WAS', 'fc09a545009820bb'], // AJ Dybantsa
  ['1643408', '5041955', 'UTA', '7eb8be4ad5a54359'], // Darryn Peterson
  ['1643409', '5041935', 'MEM', 'c716427160d0d560'], // Cameron Boozer
  ['1643410', '5095151', 'CHI', 'f51f88d21b52db87'], // Caleb Wilson
  ['1643411', '5142620', 'SAC', '6ab0f112dc8634f7'], // Darius Acuff Jr.
  ['1643412', '5149077', 'ATL', '0177df9dd9145418'], // Kingston Flemings
  ['1643413', '5254165', 'LAC', 'ba8ccf996ed3b3a2'], // Keaton Wagler
  ['1643414', '5101761', 'BKN', 'cef7b35cd03617d9'], // Mikel Brown Jr.
  ['1643415', '5082206', 'MIL', '8653e11f6c16b2b4'], // Brayden Burries
  ['1643509', '5041951', 'CLE', '0bd780005a94d1fd'], // Meleek Thomas
  ['1643530', '5174983', 'OKC', '6dd7017566acbcfe'], // Aday Mara
  ['1627936', '2991350', 'OKC', 'f6e42f57879a98fa'], // Alex Caruso
  ['1629651', '4278067', 'CHI', '1d3c808ef12d79cb'], // Nic Claxton
  ['1642892', '5241364', 'OKC', '42dfe8b6d892ced3'], // Bennett Stirtz
  ['1631124', '4432181', 'DEN', 'ce064413af4585dd'], // Julian Strawther
  ['204456', '2530530', 'IND', '505a055a0cc7cb1d'], // T.J. McConnell
  ['1642863', '5203685', 'PHX', '0f698814129dd11e'], // Khaman Maluach
  ['1626171', '3064482', 'MIA', '058eef1345225d18'], // Bobby Portis Jr.
  ['1631250', '4397233', 'MIL', 'fe352a9816e9c2d6'], // Pete Nance
  ['1643512', '5149115', 'TOR', '6af99f2772a72320'], // Allen Graves
  ['1630191', '4432810', 'MEM', 'ca3cb3d7721a79a4'], // Isaiah Stewart
  ['1630692', '4278402', 'PHX', '1a832233713c16e3'], // Jordan Goodwin
  ['1628991', '4277961', 'UTA', '8c73fbbbb2bebaee'], // Jaren Jackson Jr.
  ['1629684', '4066218', 'CHA', '3c0b33a049a30d3f'], // Grant Williams
  ['1631245', '4592829', 'IND', '8a74109a872817c9'], // Quenton Jackson
  ['203994', '3102530', 'UTA', '3b223162eee3b74d'], // Jusuf Nurkić
  ['1626168', '3136196', 'MIN', '3afc276619e63f04'], // Trey Lyles
  ['1630573', '4065804', 'BOS', 'e13ab1a2dc135561'], // Sam Hauser
  ['201942', '3978', 'DEN', '745ec2fb03056a7b'], // DeMar DeRozan
  ['1641729', '5105839', 'UTA', '392c07d98dfa157e'], // Brice Sensabaugh
  ['1642883', '4602025', 'CHA', '102f922bf7bba1cd'], // Sion James
  ['1629004', '3133602', 'UTA', 'dcb82f2dc059868f'], // Svi Mykhailiuk
  ['1630611', '4997536', 'GSW', '1aa5c7f6f76f580c'], // Gui Santos
  ['1641744', '4600663', 'MEM', 'ef03708cdeca490a'], // Zach Edey
  ['1642419', '4431893', 'TOR', '7a9942dcb1e50cbf'], // Jamison Battle
  ['1630200', '4395626', 'CHI', '4c5e854ae79a66ed'], // Tre Jones
  ['1642274', '5061589', 'NOP', '80ea0a97210214b5'], // Yves Missi
  ['1630167', '4278355', 'IND', '3adc4e71507743d5'], // Obi Toppin
  ['1631200', '4594326', 'MEM', '4d57255fd44fb05c'], // Kris Murray
  ['1630172', '4431687', 'CHI', '3d0bea39284e53b4'], // Patrick Williams
  ['1643516', '4873153', 'DAL', '448678af52af8a6d'], // Morez Johnson Jr.
  ['1643553', '5107157', 'MIA', '26e0ed5052c34314'], // Ryan Conwell
  ['1630182', '4432811', 'UTA', '3c67af4114119628'], // Josh Green
  ['1630572', '4278580', 'LAL', '75cc78bfa1db34c3'], // Sandro Mamukelashvili
  ['1631248', '4593841', 'BOS', '44339e2f37746639'], // Baylor Scheierman
  ['1642920', '4702352', 'LAC', 'a8999ae0f415d260'], // Kobe Sanders
  ['1642263', '4711272', 'HOU', '07c7b84369da548d'], // Reed Sheppard
  ['1627741', '2990984', 'CHI', 'ba7d2f3679ab502e'], // Buddy Hield
  ['1629673', '4277956', 'BKN', 'f0189f8dd4a957c1'], // Jordan Poole
  ['1629011', '4351852', 'BOS', '1b57eb3d9a3a87f4'], // Mitchell Robinson
  ['1643417', '5164559', 'MIL', '196b3bfb42957340'], // Nate Ament
  ['1641750', '4576060', 'CHA', '352a2c17e47ea46b'], // Ryan Kalkbrenner
  ['1629048', '4348700', 'ORL', '6fd287c264364823'], // Goga Bitadze
  ['1642848', '5238230', 'WAS', 'e26d90b059a69459'], // Tre Johnson
  ['1631165', '4702177', 'BKN', '2c2fdbb3adc4636d'], // Keon Ellis
  ['1631230', '4870562', 'PHI', '7c04f145f8c6a7c8'], // Dominick Barlow
  ['1631105', '4433621', 'DET', '16b099297207524b'], // Jalen Duren
  ['1626220', '2583632', 'CHA', '5ea8fa27f7f5c394'], // Royce O'Neale
  ['1630551', '4432907', 'WAS', 'f0a2f54ea5353246'], // Justin Champagnie
  ['1642350', '4698719', 'DEN', 'edf9834a9ecc2247'], // Trevon Brazile
  ['1630540', '4431823', 'NYK', 'c6f86e44ce1685cb'], // Miles McBride
  ['1642878', '5023693', 'CLE', '65175c6ca7aaa9f3'], // Tyrese Proctor
  ['1631172', '4997526', 'MIL', 'f7e0d7da3a2b3b67'], // Ousmane Dieng
  ['1630538', '4592492', 'MIN', '7712c1f09694cd2e'], // Bones Hyland
  ['1642954', '4897262', 'GSW', '80c8796e623029c5'], // Will Richard
  ['1642914', '4781746', 'MEM', 'f1f89b3e56b7186d'], // Javon Small
  ['1629646', '4397886', 'GSW', '2c2d908942ced070'], // Charles Bassey
  ['1629645', '4397140', 'ORL', '85af3782c0c16c3c'], // Kevin Porter Jr.
  ['1627777', '2990969', 'GSW', '0a0c2cfb1f0e4909'], // Georges Niang
  ['1642866', '5279133', 'MIN', 'f1de91b582258c62'], // Joan Beringer
  ['1631119', '4432823', 'OKC', 'efafb65ad9c5045e'], // Jaylin Williams
  ['1630570', '4431675', 'NOP', 'e3d9d71682a7959f'], // Trendon Watford
  ['1628964', '4277919', 'UTA', '984ffd8e4195a771'], // Mo Bamba
  ['1629750', '2596112', 'DET', '9a3eef9dc004c159'], // Javonte Green
  ['1641842', '4683771', 'DET', '05574c26356eabd5'], // Ronald Holland II
  ['1642346', '4888725', 'PHX', 'fcf5edc1a836721e'], // Ryan Dunn
  ['1642461', '4592427', 'DEN', '045fdee1baf01295'], // Spencer Jones
  ['1629057', '4066211', 'POR', '0122208cccb33a19'], // Robert Williams III
  ['1641717', '4683692', 'OKC', '737bc8ee14bca336'], // Cason Wallace
  ['1641716', '5106060', 'IND', '71722ee6d560783c'], // Jarace Walker
  ['1641775', '4683689', 'BOS', 'a3c4b091d8d76cea'], // Jordan Walsh
  ['1642615', '4279143', 'TOR', '21c012c0050f7602'], // Tyreke Key
  ['1642268', '4683766', 'UTA', 'f0efa0eabc3f5f56'], // Isaiah Collier
  ['1641713', '5105550', 'MEM', '6f26d50033da8a93'], // GG Jackson
  ['203084', '6578', 'SAS', 'edf7588be84bbbd7'], // Harrison Barnes
  ['1641740', '4432247', 'MIN', '6ea31aa29c79b350'], // Jaylen Clark
  ['1630643', '4065731', 'IND', '58cecebe672d6f29'], // Jay Huff
  ['1641854', '4701233', 'CLE', '9099040aa610fb6a'], // Craig Porter Jr.
  ['1642278', '4433225', 'NYK', '8c0c52caa748c60a'], // Tyler Kolek
  ['1641767', '4433076', 'IND', '16c555048f39ce36'], // Ben Sheppard
  ['203903', '2528426', 'NYK', '731ce75d9eaf5dca'], // Jordan Clarkson
  ['1641761','4702670','BKN','21adadb325af09d0'], // Grant Nelson
  ['1641711','5106258','LAC','8f2837f6f2b4eb5a'], // Gradey Dick
  ['1631121','4576086','NOP','3106986a6128d027'], // Bryce McGowens
  ['1628370','4066262','SAC','a0d4b587f3f7b961'], // Malik Monk
  ['202696','6478','ORL','5efd883b2867f2e0'], // Nikola Vučević
  ['1629111','3146557','ATL','1e909932c89a2985'], // Jock Landale
  ['1642383','4896372','DAL','718d3d7fc041786f'], // Walter Clayton Jr.
  ['1631255','4997538','NOP','c13e3aab2d70a8ee'], // Karlo Matković
  ['1629006','4065663','UTA','8e2d2eeadefc2bfe'], // Josh Okogie
  ['1630314','4397040','GSW','793e2273004a133e'], // Brandon Williams
  ['1630543','4432170','LAC','7ef6cbbe6a4953b5'], // Isaiah Jackson
  ['1643544','5106262','ATL','99fde8ad3a78fabb'], // Zuby Ejiofor
  ['1642868','5061568','SAS','8719a584089bf74f'], // Carter Bryant
  ['1641778','4395650','SAC','8a593da7d010d403'], // Leaky Black
  ['1642875','4898371','SAC','0667a1441d86f30a'], // Maxime Raynaud
  ['1630590','4431785','MEM','19d37aef1c074a02'], // Scotty Pippen Jr.
  ['1630560','4432174','UTA','26a3fd735737535b'], // Cam Thomas
  ['201143','3213','GSW','aba72d38f4647cbe'], // Al Horford
  ['1628379','3913174','PHX','72fa4f05b1d57ec0'], // Luke Kennard
  ['1643515','5060701','CHA','af2afd3f0521be03'], // Christian Anderson
  ['1630557','4280151','ATL','d0dc120b03e5429e'], // Corey Kispert
  ['1642877','4432185','OKC','14365bfd2cc740bb'], // Micah Peavy
  ['1631108','4432582','DAL','ebd68b7a4868b008'], // Max Christie
  ['1643567','5106058','SAC','cec5a614cd1818a2'], // Emanuel Sharp
  ['1626209','2995706','CLE','7a94301050ff8d0c'], // Mario Hezonja
  ['1642857','5214640','MIL','6f5929174b8fe580'], // Kasparas Jakučionis
  ['1631260','4397475','MIL','19683beec9fbcbf5'], // AJ Green
  ['1641707','4684806','MEM','e433d39b290eee46'], // Taylor Hendricks
  ['1629012','4277811','LAL','5e980752e5ffeecd'], // Collin Sexton
  ['1630583','4593125','DAL','71731fff3e076c10'], // Santi Aldama
  ['2544','1966','PHI','050035419a98da9f'], // LeBron James
]);
const BY_NBA = new Map(HOODIE_ROWS.map(r => [r[0], r]));
const BY_ESPN = new Map(HOODIE_ROWS.map(r => [r[1], r]));

function exactId(value) {
  if (value == null || value === '') return '';
  if (typeof value !== 'string' && !(typeof value === 'number' && Number.isSafeInteger(value))) return null;
  const id = String(value);
  return /^[1-9][0-9]{0,11}$/.test(id) ? id : null;
}

export function hoodiePropsPortraitFor(row, surface) {
  if (!SURFACES.has(surface)) return null;
  const direct = exactId(row?.nbaPlayerId);
  const season = exactId(row?.nbaStats?.nbaPlayerId);
  const espn = exactId(row?.espnPlayerId);
  if (direct === null || season === null || espn === null) return null;
  const hit = BY_NBA.get(direct || season) ?? (direct || season ? undefined : BY_ESPN.get(espn));
  if (!hit || row.team !== hit[2]) return null;
  if ((direct && direct !== hit[0]) || (season && season !== hit[0]) || (espn && espn !== hit[1])) return null;
  return { path: `/court-kings/heads/${hit[0]}-hoodie.${hit[3]}.webp`, pad: 0, shift: 0, clip: 0 };
}
