// The moves deck: famous attacks, poses and gestures somebody can act out in a
// living room. No data source the arcade reads has these (not AniList, not the
// fact pack), so this file IS the data, hand-edited like aniquiz/famousLines.js.
// Every move is checked against its show's Fandom wiki, and moveSources.js names
// the page: a move with no page describing it does not go in (Caden's call,
// 2026-12-31). `node scripts/check-moves.js` checks them all.
//
// The rules every entry follows:
//
// - **A body can do it.** A move that is only a word or only an explosion gives
//   the actor nothing to do. Hand signs, stances, runs and poses are the best.
// - **It is on screen in the anime**, under the English name most fans use.
//   Other names people say (the Japanese one, a common short form) go in
//   `accept`, or a player who knows the move is marked wrong.
// - **When a name is doubtful it is left out**: a wrong name marks the players
//   who know the show wrong.
// - **No two moves share an answer**, in any show (moves.test.js).
//
// `shows` are the starts of the titles a list may carry, not whole titles:
// "Demon Slayer" is "Demon Slayer: Kimetsu no Yaiba" and every arc of it
// (isShow below). A move is dealt only at a table with its show on a list.
//
// Ids are what a room and this device's recent deals store, so never reuse one
// (dropped, with no page to back them: naruto-run, akira-slide).
import { words } from '../../shared/utils/nameMatch.js';

const m = (id, name, by, shows, accept = []) => ({ id, name, by, shows: [shows].flat(), accept });

export const MOVES = [
  // Naruto
  m('rasengan', 'Rasengan', 'Naruto', 'Naruto', ['spiraling sphere']),
  m('chidori', 'Chidori', 'Sasuke', 'Naruto', ['one thousand birds', 'lightning blade', 'raikiri']),
  m('shadow-clone', 'Shadow Clone Jutsu', 'Naruto', 'Naruto', ['shadow clone', 'shadow clones', 'kage bunshin', 'kage bunshin no jutsu']),
  m('fireball-jutsu', 'Fireball Jutsu', 'Sasuke', 'Naruto', ['fireball', 'fire style fireball jutsu', 'fire style', 'katon', 'katon gokakyu no jutsu']),
  m('summoning-jutsu', 'Summoning Jutsu', 'Jiraiya', 'Naruto', ['summoning', 'kuchiyose', 'kuchiyose no jutsu']),
  m('byakugan', 'Byakugan', 'Neji and Hinata', 'Naruto', ['white eye']),
  m('sharingan', 'Sharingan', 'Sasuke and Kakashi', 'Naruto', ['copy wheel eye']),
  m('rasenshuriken', 'Rasenshuriken', 'Naruto', 'Naruto', ['wind style rasenshuriken', 'rasen shuriken']),
  m('primary-lotus', 'Primary Lotus', 'Rock Lee', 'Naruto', ['front lotus', 'lotus']),
  m('drunken-fist', 'Drunken Fist', 'Rock Lee', 'Naruto', ['drunk rock lee', 'drunken boxing']),
  m('shadow-possession', 'Shadow Possession Jutsu', 'Shikamaru', 'Naruto', ['shadow possession', 'shadow paralysis', 'kagemane', 'kagemane no jutsu']),
  m('forehead-poke', 'Itachi’s Forehead Poke', 'Itachi', 'Naruto', ['forehead poke', 'itachi poke', 'poking sasuke’s forehead']),
  m('sand-coffin', 'Sand Coffin', 'Gaara', 'Naruto', ['sabaku kyu']),
  m('sixty-four-palms', 'Eight Trigrams Sixty-Four Palms', 'Neji', 'Naruto', ['64 palms', 'sixty four palms', 'eight trigrams 64 palms', '8 trigrams 64 palms']),
  m('shinra-tensei', 'Shinra Tensei', 'Pain', 'Naruto', ['almighty push']),
  m('eight-gates', 'Eight Gates', 'Might Guy', 'Naruto', ['eight inner gates', '8 gates', 'opening the gates']),

  // One Piece
  m('gum-gum-pistol', 'Gum-Gum Pistol', 'Luffy', 'One Piece', ['gomu gomu no pistol', 'gomu gomu no pisutoru']),
  m('gum-gum-gatling', 'Gum-Gum Gatling', 'Luffy', 'One Piece', ['gum gum gatling gun', 'gomu gomu no gatling']),
  m('gum-gum-bazooka', 'Gum-Gum Bazooka', 'Luffy', 'One Piece', ['gomu gomu no bazooka']),
  m('gum-gum-balloon', 'Gum-Gum Balloon', 'Luffy', 'One Piece', ['gomu gomu no fusen']),
  m('gear-second', 'Gear Second', 'Luffy', 'One Piece', ['second gear', 'gear 2', 'gear two']),
  m('gear-fifth', 'Gear Fifth', 'Luffy', 'One Piece', ['fifth gear', 'gear 5', 'gear five']),
  m('diable-jambe', 'Diable Jambe', 'Sanji', 'One Piece', ['devil leg']),
  m('three-sword-style', 'Three Sword Style', 'Zoro', 'One Piece', ['santoryu', '3 sword style', 'three swords']),
  m('fire-fist', 'Fire Fist', 'Ace', 'One Piece', ['hiken']),
  m('vivi-x', 'Showing the X on Your Arm', 'The Straw Hats, saying goodbye to Vivi', 'One Piece', ['x on arm', 'raising the x', 'x mark', 'vivi goodbye']),

  // Dragon Ball
  m('kamehameha', 'Kamehameha', 'Goku', 'Dragon Ball', ['kame hame ha', 'turtle devastation wave']),
  m('spirit-bomb', 'Spirit Bomb', 'Goku', 'Dragon Ball', ['genki dama', 'genkidama']),
  m('super-saiyan', 'Going Super Saiyan', 'Goku', 'Dragon Ball', ['super saiyan', 'super saiyan transformation', 'ssj', 'turning super saiyan']),
  m('fusion-dance', 'Fusion Dance', 'Goten and Trunks', 'Dragon Ball', ['fusion', 'fusion ha', 'metamoran fusion']),
  m('instant-transmission', 'Instant Transmission', 'Goku', 'Dragon Ball', ['teleport', 'teleportation', 'shunkan ido']),
  m('solar-flare', 'Solar Flare', 'Tien', 'Dragon Ball', ['taiyoken']),
  m('final-flash', 'Final Flash', 'Vegeta', 'Dragon Ball'),
  m('galick-gun', 'Galick Gun', 'Vegeta', 'Dragon Ball', ['garlic gun', 'galick ho']),
  m('special-beam-cannon', 'Special Beam Cannon', 'Piccolo', 'Dragon Ball', ['makankosappo']),
  m('destructo-disc', 'Destructo Disc', 'Krillin', 'Dragon Ball', ['kienzan', 'destructo disk']),
  m('kaio-ken', 'Kaio-ken', 'Goku', 'Dragon Ball', ['kaioken', 'kaio ken times 10']),
  m('ultra-instinct', 'Ultra Instinct', 'Goku', 'Dragon Ball', ['migatte no gokui']),
  m('flying-nimbus', 'Riding the Flying Nimbus', 'Goku', 'Dragon Ball', ['flying nimbus', 'nimbus', 'kinto un', 'nimbus cloud']),

  // Bleach
  m('bankai', 'Bankai', 'Ichigo', 'Bleach', ['final release']),
  m('getsuga-tensho', 'Getsuga Tensho', 'Ichigo', 'Bleach', ['getsuga tenshou', 'moon fang heaven piercer']),
  m('hollow-mask', 'Putting On the Hollow Mask', 'Ichigo', 'Bleach', ['hollow mask', 'hollowfication', 'hollow ichigo']),
  m('senbonzakura', 'Senbonzakura', 'Byakuya', 'Bleach', ['scatter senbonzakura', 'thousand cherry blossoms']),

  // Jujutsu Kaisen
  m('domain-expansion', 'Domain Expansion', 'Gojo and Sukuna', 'Jujutsu Kaisen', ['ryoiki tenkai', 'infinite void', 'unlimited void', 'malevolent shrine']),
  m('black-flash', 'Black Flash', 'Yuji', 'Jujutsu Kaisen', ['kokusen']),
  m('hollow-purple', 'Hollow Purple', 'Gojo', 'Jujutsu Kaisen', ['hollow technique purple', 'purple', 'murasaki']),
  m('cursed-speech', 'Cursed Speech', 'Inumaki', 'Jujutsu Kaisen', ['inumaki cursed speech']),
  m('boogie-woogie', 'Boogie Woogie', 'Todo', 'Jujutsu Kaisen', ['todo clap', 'todo’s clap']),
  m('divine-dogs', 'Divine Dogs', 'Megumi', 'Jujutsu Kaisen', ['divine dog', 'demon dogs', 'demon dog']),
  m('ratio-technique', 'Ratio Technique', 'Nanami', 'Jujutsu Kaisen', ['ratio', 'seven three', '7 3']),
  m('resonance', 'Straw Doll Technique', 'Nobara', 'Jujutsu Kaisen', ['resonance', 'straw doll', 'straw doll resonance']),
  m('gojo-blindfold', 'Gojo Lifting His Blindfold', 'Gojo', 'Jujutsu Kaisen', ['gojo blindfold', 'blindfold', 'taking off the blindfold', 'six eyes']),

  // Demon Slayer
  m('water-breathing', 'Water Breathing', 'Tanjiro', 'Demon Slayer', ['water wheel', 'mizu no kokyu']),
  m('thunderclap-and-flash', 'Thunderclap and Flash', 'Zenitsu', 'Demon Slayer', ['thunder breathing', 'thunder breathing first form', 'thunderclap', 'godspeed zenitsu']),
  m('hinokami-kagura', 'Hinokami Kagura', 'Tanjiro', 'Demon Slayer', ['dance of the fire god', 'sun breathing']),
  m('beast-breathing', 'Beast Breathing', 'Inosuke', 'Demon Slayer', ['inosuke charge', 'pig assault']),
  m('flame-breathing', 'Flame Breathing', 'Rengoku', 'Demon Slayer', ['fire breathing']),
  m('nezuko-box', 'Nezuko Climbing Into Her Box', 'Nezuko', 'Demon Slayer', ['nezuko box', 'nezuko in a box', 'carrying nezuko']),

  // My Hero Academia
  m('detroit-smash', 'Detroit Smash', 'Deku and All Might', 'My Hero Academia'),
  m('united-states-of-smash', 'United States of Smash', 'All Might', 'My Hero Academia', ['us of smash']),
  m('plus-ultra', 'Plus Ultra', 'U.A. High', 'My Hero Academia', ['go beyond plus ultra', 'go beyond']),
  m('howitzer-impact', 'Howitzer Impact', 'Bakugo', 'My Hero Academia', ['howitzer']),
  m('flashfire-fist', 'Flashfire Fist', 'Endeavor', 'My Hero Academia', ['flash fire fist', 'jet burn']),
  m('recipro-burst', 'Recipro Burst', 'Iida', 'My Hero Academia', ['reciproburst']),
  m('zero-gravity', 'Zero Gravity', 'Uraraka', 'My Hero Academia', ['float', 'uraraka release', 'uravity']),
  m('deku-muttering', 'Deku Muttering Into His Notebook', 'Deku', 'My Hero Academia', ['deku muttering', 'deku notebook', 'deku taking notes', 'muttering']),

  // Hunter x Hunter
  m('jajanken', 'Jajanken', 'Gon', 'Hunter x Hunter', ['rock paper scissors', 'jajanken rock', 'rock', 'janken']),
  m('godspeed', 'Godspeed', 'Killua', 'Hunter x Hunter', ['kanmuru', 'whirlwind']),
  m('bungee-gum', 'Bungee Gum', 'Hisoka', 'Hunter x Hunter', ['bungee gum has the properties of both rubber and gum']),
  m('hundred-type', '100-Type Guanyin Bodhisattva', 'Netero', 'Hunter x Hunter', ['100 type guanyin', 'guanyin bodhisattva', 'netero prayer', 'netero praying', '10000 punches', 'ten thousand punches']),
  m('heart-steal', 'Stealing a Heart', 'Killua', 'Hunter x Hunter', ['steal a heart', 'heart steal', 'killua heart', 'ripping out a heart']),

  // Attack on Titan
  m('titan-bite', 'Biting Your Hand to Turn Into a Titan', 'Eren', 'Attack on Titan', ['titan transformation', 'turning into a titan', 'transforming into a titan', 'biting hand', 'biting your hand', 'titan shift', 'titan shifting']),
  m('survey-salute', 'The Survey Corps Salute', 'The Survey Corps', 'Attack on Titan', ['salute', 'scout salute', 'survey corps salute', 'dedicate your heart', 'dedicate your hearts', 'offer your hearts', 'shinzou wo sasageyo', 'sasageyo']),
  m('odm-gear', 'Using ODM Gear', 'The Survey Corps', 'Attack on Titan', ['odm gear', '3dmg', '3d maneuver gear', 'omni directional mobility gear', 'vertical maneuvering equipment']),
  m('levi-cleaning', 'Levi Cleaning', 'Levi', 'Attack on Titan', ['cleaning levi', 'levi cleaning the room']),
  m('the-rumbling', 'The Rumbling', 'Eren', 'Attack on Titan', ['rumbling']),

  // One-Punch Man
  m('serious-punch', 'Serious Punch', 'Saitama', 'One-Punch Man', ['serious series serious punch', 'one punch', 'normal punch']),
  m('serious-side-hops', 'Serious Side Hops', 'Saitama', 'One-Punch Man', ['serious side steps', 'side hops', 'serious sideways jumps', 'side steps']),
  m('saitama-training', 'Saitama’s Training', 'Saitama', 'One-Punch Man', ['100 push ups', '100 push ups 100 sit ups 100 squats', 'saitama workout', 'saitama training plan', 'push ups']),

  // JoJo
  m('ora-ora', 'Ora Ora Ora', 'Jotaro', 'JoJo', ['ora', 'ora ora', 'ora ora ora ora', 'star platinum']),
  m('muda-muda', 'Muda Muda Muda', 'Dio', 'JoJo', ['muda', 'muda muda', 'muda muda muda muda', 'useless useless useless']),
  m('jojo-pose', 'A JoJo Pose', 'Everyone', 'JoJo', ['jojo pose', 'jojo posing', 'posing']),
  m('za-warudo', 'The World', 'Dio', 'JoJo', ['za warudo', 'stopping time', 'time stop', 'toki wo tomare']),
  m('road-roller', 'Road Roller', 'Dio', 'JoJo', ['road roller da', 'steamroller']),
  m('hamon', 'Hamon', 'Joseph', 'JoJo', ['ripple', 'hamon breathing', 'the ripple']),
  m('emerald-splash', 'Emerald Splash', 'Kakyoin', 'JoJo'),
  m('menacing-walk', 'Oh? You’re Approaching Me?', 'Dio and Jotaro', 'JoJo', ['approaching me', 'you’re approaching me', 'youre approaching me', 'oh youre approaching me', 'menacing walk']),

  // Fullmetal Alchemist
  m('clap-alchemy', 'Clapping to Use Alchemy', 'Edward', 'Fullmetal Alchemist', ['alchemy', 'clap alchemy', 'transmutation', 'clapping alchemy', 'transmute']),
  m('flame-alchemy', 'Flame Alchemy', 'Mustang', 'Fullmetal Alchemist', ['finger snap', 'snapping fingers', 'mustang snap', 'roy mustang snap', 'mustang’s snap']),
  m('armstrong-flex', 'Armstrong Flexing', 'Major Armstrong', 'Fullmetal Alchemist', ['armstrong flex', 'armstrong muscles', 'flexing', 'armstrong sparkles']),

  // Chainsaw Man
  m('pull-cord', 'Pulling the Chainsaw Cord', 'Denji', 'Chainsaw Man', ['pulling the cord', 'pull the cord', 'chainsaw cord', 'chainsaw transformation', 'turning into chainsaw man', 'denji transformation']),
  m('kon', 'Kon', 'Aki', 'Chainsaw Man', ['fox devil', 'summoning the fox devil', 'aki kon', 'kon fox devil']),
  m('makima-bang', 'Makima’s Finger Gun', 'Makima', 'Chainsaw Man', ['makima bang', 'makima finger gun', 'makima finger guns']),

  // Fairy Tail
  m('fire-dragon-roar', 'Fire Dragon’s Roar', 'Natsu', 'Fairy Tail', ['fire dragon roar', 'roar of the fire dragon', 'dragon roar']),
  m('requip', 'Requip', 'Erza', 'Fairy Tail', ['re equip', 'reequip', 'erza changing armor', 'heavens wheel armor']),
  m('ice-make', 'Ice-Make Magic', 'Gray', 'Fairy Tail', ['ice make', 'ice make lance', 'ice make hammer']),
  m('gray-stripping', 'Gray Losing His Clothes', 'Gray', 'Fairy Tail', ['gray stripping', 'gray taking his shirt off', 'gray taking off his clothes']),
  m('celestial-gate', 'Opening a Celestial Gate', 'Lucy', 'Fairy Tail', ['celestial spirit key', 'celestial key', 'open gate', 'celestial spirit summoning', 'opening a gate']),
  m('fairy-tail-sign', 'The Fairy Tail Hand Sign', 'The guild', 'Fairy Tail', ['fairy tail sign', 'fairy tail hand sign', 'fairy tail salute', 'fairy tail finger']),

  // Sword Art Online
  m('starburst-stream', 'Starburst Stream', 'Kirito', 'Sword Art Online', ['star burst stream']),
  m('dual-blades', 'Dual Blades', 'Kirito', 'Sword Art Online', ['dual wielding', 'dual wield', 'dual swords']),
  m('link-start', 'Link Start', 'Kirito', 'Sword Art Online', ['putting on the nervegear', 'nervegear', 'nerve gear']),
  m('sao-menu', 'Opening the Game Menu', 'Every player', 'Sword Art Online', ['opening the menu', 'open menu', 'sao menu', 'game menu', 'menu']),

  // Sports
  m('quick-attack', 'The Freak Quick', 'Hinata and Kageyama', 'HAIKYU', ['quick attack', 'freak quick attack', 'quick', 'minus tempo', 'hinata spike', 'god like quick attack']),
  m('rolling-thunder', 'Rolling Thunder', 'Nishinoya', 'HAIKYU', ['nishinoya roll', 'rolling receive', 'rolling thunder again']),
  m('jump-float-serve', 'Jump Float Serve', 'Yamaguchi', 'HAIKYU', ['jump floater', 'float serve', 'jump floater serve']),
  m('ignite-pass', 'Ignite Pass', 'Kuroko', 'Kuroko', ['ignite pass kai']),
  m('vanishing-drive', 'Vanishing Drive', 'Kuroko', 'Kuroko'),
  m('emperor-eye', 'Emperor Eye', 'Akashi', 'Kuroko', ['ankle break', 'ankle breaker']),
  m('misdirection', 'Misdirection', 'Kuroko', 'Kuroko', ['misdirection overflow']),
  m('phantom-shot', 'Phantom Shot', 'Kuroko', 'Kuroko'),
  m('dempsey-roll', 'Dempsey Roll', 'Ippo', 'Hajime no Ippo'),
  m('gazelle-punch', 'Gazelle Punch', 'Ippo', 'Hajime no Ippo'),
  m('liver-blow', 'Liver Blow', 'Ippo', 'Hajime no Ippo', ['liver punch', 'liver shot']),
  m('flicker-jab', 'Flicker Jab', 'Mashiba', 'Hajime no Ippo', ['flicker', 'flicker jabs']),
  m('direct-shot', 'Direct Shot', 'Isagi', 'Blue Lock', ['direct shoot', 'isagi volley', 'volley']),
  m('gutter-run', 'Gutter Run', 'Takumi', 'Initial D', ['drift', 'drifting', 'gutter drift', 'inertia drift', 'gutter technique']),

  // Yu Yu Hakusho
  m('spirit-gun', 'Spirit Gun', 'Yusuke', ['Yu Yu Hakusho', 'YuYu Hakusho'], ['rei gun', 'reigun', 'reigan', 'rei gan']),
  m('rose-whip', 'Rose Whip', 'Kurama', ['Yu Yu Hakusho', 'YuYu Hakusho']),
  m('darkness-flame', 'Dragon of the Darkness Flame', 'Hiei', ['Yu Yu Hakusho', 'YuYu Hakusho'], ['black dragon', 'darkness flame', 'dragon of darkness flame']),
  m('spirit-sword', 'Spirit Sword', 'Kuwabara', ['Yu Yu Hakusho', 'YuYu Hakusho'], ['reiken', 'rei ken']),

  // Magic, pets and transformations
  m('moon-prism', 'Moon Prism Power', 'Sailor Moon', ['Sailor Moon', 'Pretty Guardian Sailor Moon', 'Pretty Soldier Sailor Moon'], ['moon prism power make up', 'sailor moon transformation']),
  m('moon-tiara', 'Moon Tiara Action', 'Sailor Moon', ['Sailor Moon', 'Pretty Guardian Sailor Moon', 'Pretty Soldier Sailor Moon'], ['moon tiara magic', 'moon tiara', 'moon tiara boomerang']),
  m('punish-you', 'In the Name of the Moon, I’ll Punish You', 'Sailor Moon', ['Sailor Moon', 'Pretty Guardian Sailor Moon', 'Pretty Soldier Sailor Moon'], ['in the name of the moon', 'i’ll punish you', 'ill punish you', 'sailor moon pose']),
  m('poke-ball', 'Throwing a Poké Ball', 'Ash', ['Pokemon', 'Pokémon'], ['poke ball', 'pokeball', 'throwing a pokeball', 'catching a pokemon', 'pokemon go', 'i choose you', 'pikachu i choose you']),
  m('thunderbolt', 'Thunderbolt', 'Pikachu', ['Pokemon', 'Pokémon'], ['pikachu thunderbolt', '10 man volt', '100000 volts']),
  m('blasting-off', 'Team Rocket Blasting Off Again', 'Team Rocket', ['Pokemon', 'Pokémon'], ['blasting off', 'blasting off again', 'team rocket blasting off', 'team rocket’s blasting off again', 'looks like team rocket’s blasting off again']),
  m('digivolve', 'Digivolving', 'The Digimon', 'Digimon', ['digivolve', 'digivolution', 'evolution']),
  m('draw-card', 'Drawing a Card', 'Yugi', ['Yu-Gi-Oh', 'Yu☆Gi☆Oh'], ['draw', 'draw a card', 'my turn draw', 'heart of the cards', 'i draw', 'its time to duel', 'it’s time to duel']),

  // Psychics, robots and geniuses
  m('geass', 'Using the Geass', 'Lelouch', 'Code Geass', ['geass', 'lelouch vi britannia commands you', 'lelouch commands you', 'i command you']),
  m('write-name', 'Writing a Name in the Death Note', 'Light', 'Death Note', ['writing in the death note', 'writing a name', 'writing names', 'writing in the notebook']),
  m('potato-chip', 'I’ll Take a Potato Chip and Eat It', 'Light', 'Death Note', ['potato chip', 'taking a potato chip', 'eating a potato chip', 'eating potato chips', 'ill take a potato chip', 'i’ll take a potato chip', 'potato chips']),
  m('l-sitting', 'Sitting Like L', 'L', 'Death Note', ['l sitting', 'sit like l', 'l’s sitting pose', 'l crouching', 'l pose']),
  m('gendo-pose', 'The Gendo Pose', 'Gendo', ['Neon Genesis Evangelion', 'Evangelion'], ['gendo', 'gendo sitting', 'gendo hands']),
  m('at-field', 'A.T. Field', 'The Evas', ['Neon Genesis Evangelion', 'Evangelion'], ['at field', 'absolute terror field']),
  m('congratulations', 'Congratulations!', 'Everyone around Shinji', ['Neon Genesis Evangelion', 'Evangelion'], ['omedetou', 'congratulations scene', 'clapping for shinji']),
  m('giga-drill', 'Giga Drill Break', 'Simon', ['Gurren Lagann', 'Tengen Toppa Gurren Lagann'], ['giga drill breaker', 'giga drill']),
  m('kamina-point', 'Pointing to the Heavens', 'Kamina', ['Gurren Lagann', 'Tengen Toppa Gurren Lagann'], ['kamina pose', 'kamina pointing', 'pointing at the sky', 'pierce the heavens']),
  m('salt-splash', 'Salt Splash', 'Reigen', 'Mob Psycho 100', ['reigen salt', 'throwing salt', 'salt']),
  m('mad-scientist', 'Hououin Kyouma’s Phone Call', 'Okabe', 'Steins;Gate', ['el psy kongroo', 'el psy congroo', 'el psy kongoroo', 'talking on the phone', 'okabe phone', 'okabe on the phone', 'hououin kyouma', 'mad scientist']),
  m('sandevistan', 'Sandevistan', 'David', ['Cyberpunk: Edgerunners', 'Cyberpunk Edgerunners'], ['sandy', 'using the sandevistan']),

  // Fantasy and isekai
  m('explosion', 'Explosion!', 'Megumin', 'KonoSuba', ['megumin explosion', 'explosion magic', 'megumin casting explosion']),
  m('steal', 'Steal', 'Kazuma', 'KonoSuba', ['kazuma steal', 'stealing']),
  m('natures-beauty', 'Nature’s Beauty', 'Aqua', 'KonoSuba', ['party trick', 'aqua’s party trick', 'aqua party trick', 'party tricks', 'water fans', 'nature beauty']),
  m('return-by-death', 'Return by Death', 'Subaru', ['Re:Zero', 'Re Zero'], ['subaru dying', 'subaru respawning', 'coming back to life', 'respawning']),
  m('predator', 'Predator', 'Rimuru', 'That Time I Got Reincarnated as a Slime', ['rimuru eating', 'rimuru absorbing', 'absorbing', 'gluttony']),
  m('arise', 'Arise', 'Jinwoo', 'Solo Leveling', ['shadow extraction', 'raising shadows', 'raising the shadows']),
  m('i-am-atomic', 'I Am Atomic', 'Shadow', 'The Eminence in Shadow', ['atomic', 'i’m atomic', 'im atomic']),
  m('zoltraak', 'Zoltraak', 'Frieren and Fern', 'Frieren', ['zoltrak', 'zoltraack', 'ordinary offensive magic', 'killing magic']),
  m('mimic', 'Getting Stuck in a Mimic', 'Frieren', 'Frieren', ['mimic', 'stuck in a mimic', 'eaten by a mimic', 'frieren mimic', 'its dark im scared', 'stuck in a chest']),
  m('full-counter', 'Full Counter', 'Meliodas', ['The Seven Deadly Sins', 'Seven Deadly Sins']),
  m('excalibur', 'Excalibur', 'Saber', 'Fate', ['saber excalibur', 'ex calibur']),
  m('unlimited-blade-works', 'Unlimited Blade Works', 'Archer', 'Fate', ['ubw', 'i am the bone of my sword']),
  m('gate-of-babylon', 'Gate of Babylon', 'Gilgamesh', 'Fate', ['gates of babylon']),
  m('wind-scar', 'Wind Scar', 'Inuyasha', ['InuYasha', 'Yashahime'], ['kaze no kizu']),
  m('wind-tunnel', 'Wind Tunnel', 'Miroku', ['InuYasha', 'Yashahime'], ['kazaana', 'miroku’s hand']),
  m('sit-boy', 'Sit, Boy!', 'Kagome', 'InuYasha', ['sit boy', 'sit', 'osuwari']),
  m('soul-resonance', 'Soul Resonance', 'Maka and Soul', 'Soul Eater', ['soul eater resonance']),

  // Comedy, dances and everyday
  m('chika-dance', 'The Chika Dance', 'Chika', ['Kaguya-sama', 'Kaguya sama'], ['chika dance', 'chika’s dance', 'chikatto chika chika']),
  m('how-cute', 'How Cute', 'Kaguya', ['Kaguya-sama', 'Kaguya sama'], ['o kawaii koto', 'okawaii koto', 'how cute of you', 'kaguya smirk']),
  m('hare-hare-yukai', 'Hare Hare Yukai', 'Haruhi and the SOS Brigade', ['The Melancholy of Haruhi Suzumiya', 'Haruhi Suzumiya'], ['haruhi dance', 'the haruhi dance', 'hare hare yukai dance']),
  m('nico-nico-nii', 'Nico Nico Nii', 'Nico', 'Love Live', ['nico nico ni', 'niko niko ni', 'nico nico nee', 'niko niko nii']),
  m('anya-smirk', 'Anya’s Smirk', 'Anya', ['SPY x FAMILY', 'Spy Family', 'SPY×FAMILY'], ['anya smirk', 'anya face', 'heh', 'anya heh', 'smug anya', 'anya smug face']),
  m('waku-waku', 'Waku Waku', 'Anya', ['SPY x FAMILY', 'Spy Family', 'SPY×FAMILY'], ['waku', 'anya excited', 'wakuwaku']),
  m('yor-drunk', 'Drunk Yor Kicking', 'Yor', ['SPY x FAMILY', 'Spy Family', 'SPY×FAMILY'], ['yor kick', 'yor kicking', 'drunk yor', 'yor drunk']),
  m('spike-bang', 'Spike’s “Bang”', 'Spike', 'Cowboy Bebop', ['spike bang', 'spike finger gun', 'spike’s finger gun', 'youre gonna carry that weight']),
  m('love-and-peace', 'Love and Peace', 'Vash', 'Trigun', ['love peace', 'peace and love']),
  m('yes-my-lord', 'Yes, My Lord', 'Sebastian', 'Black Butler', ['sebastian bow', 'sebastian bowing', 'simply one hell of a butler', 'one hell of a butler']),
  m('soma-headband', 'Soma Tying His Headband', 'Soma', 'Food Wars', ['soma headband', 'tying a headband', 'headband', 'tying his headband']),
  m('atatata', 'Hundred Crack Fist', 'Kenshiro', 'Fist of the North Star', ['atatata', 'atatatata', 'hokuto hyakuretsu ken', 'hundred rending fists', 'you are already dead', 'youre already dead', 'omae wa mou shindeiru', 'hundred crack fist of the north star']),
  m('monogatari-tilt', 'The Head Tilt', 'Everyone', ['Bakemonogatari', 'Monogatari', 'Nisemonogatari'], ['head tilt', 'shaft head tilt', 'shaft tilt']),
  m('hanako-knock', 'Knocking Three Times for Hanako', 'Yashiro', 'Toilet-bound Hanako-kun', ['knocking three times', 'summoning hanako', 'knocking on the toilet door', 'hanako are you there']),
  m('finger-crack', 'Kaneki Cracking His Finger', 'Kaneki', 'Tokyo Ghoul', ['kaneki finger crack', 'cracking finger', 'finger crack', 'cracking fingers', 'cracking a finger', 'kaneki cracking fingers', '1000 minus 7']),
  m('no-face', 'No-Face Offering Gold', 'No-Face', 'Spirited Away', ['no face', 'no face gold', 'no face giving gold', 'offering gold']),
  m('totoro-trees', 'Making the Trees Grow', 'Totoro', 'My Neighbor Totoro', ['growing the trees', 'totoro dance', 'tree dance', 'growing trees', 'totoro growing the tree']),
  m('body-swap', 'Waking Up in the Wrong Body', 'Taki and Mitsuha', 'Your Name', ['body swap', 'body swapping', 'swapping bodies', 'switching bodies', 'waking up as mitsuha']),
];

const BY_ID = new Map(MOVES.map((x) => [x.id, x]));
export const moveOf = (id) => BY_ID.get(id) ?? null;

const flat = (s) => words(s).join(' ');

/**
 * Whether a list's title is one of these shows: the same words, or a title that
 * starts with them ("Naruto" is "Naruto: Shippuden", "Demon Slayer" is every
 * arc of it). By whole words, so "Fate" is Fate/Zero and never "Fatal Fury",
 * and "Akira" is not somebody's "Akiramenai".
 */
export function isShow(shows, title) {
  const t = ` ${flat(title)} `;
  return shows.some((s) => t.startsWith(` ${flat(s)} `));
}

// Every answer a move takes, flattened to letters and digits: "Gum-Gum
// Pistol", "gum gum pistol" and "gumgum pistol" are one thing said.
const LEAD = /^(the|a|an) /;
export const answerKey = (s) => flat(String(s ?? '').replace(/[’']/g, '')).replace(LEAD, '').replace(/ /g, '');
export const answersOf = (move) => [...new Set([move.name, ...move.accept].map(answerKey))];
