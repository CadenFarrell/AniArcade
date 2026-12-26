// Both names of every character the dub of these three series renamed, packed as
// `<AniList id> <English>|<Japanese>`. Checked by hand against AniList, whose own
// name is the Japanese one. What it is for, and why it is its own file: dubNames.js.
import { addDubNames } from './dubNames.js';

const ROWS = [
  // Pokémon
  '2473 Ash Ketchum|Satoshi;3936 James|Kojirou;3935 Jessie|Musashi;3854 Brock|Takeshi',
  '2909 Misty|Kasumi;3937 Meowth|Nyarth;53521 Togepi|Togepy;17783 Professor Oak|Yukinari Ookido',
  '144635 Wobbuffet|Sonans;19852 Tracey Sketchit|Kenji;183414 Weezing|Matadogas;136296 Psyduck|Koduck',
  '180037 Charizard|Lizardon;17112 Sabrina|Natsume;181415 Squirtle|Zenigame;4848 Gary Oak|Shigeru Ookido',
  '177037 Snorlax|Kabigon;177038 Bulbasaur|Fushigidane;7558 Nurse Joy|Joy;142475 Dragonite|Kairyu',
  '149754 Jigglypuff|Purin;26545 Officer Jenny|Junsa;29184 Delia Ketchum|Hanako;9881 Giovanni|Sakaki',
  '7042 Lance|Wataru;190816 Chikorita|Chicorita;18908 Jasmine|Mikan;7036 Blue Oak|Green Okido',
  '25680 Gengar|Gangar;87633 Clemont|Citron;87634 Bonnie|Eureka;146598 Korrina|Corni',
  '212867 Alain|Alan;6841 May|Haruka;6842 Max|Masato;135979 Eevee|Eievui',
  '27162 Steven Stone|Daigo Tsuwabuki;141916 Mudkip|Mizugorou;216225 Greninja|Gekkouga;3966 Dawn|Hikari',
  '133224 Piplup|Pocchama;17947 Cynthia|Shirona;12906 Paul|Shinji;169027 Chimchar|Hikozaru',
  '126016 Lana|Suiren;126014 Mallow|Mao;126017 Kiawe|Kaki;126019 Sophocles|Maamane',
  '131545 Gladion|Glazio;174858 Mimikyu|Mimikkyu;130120 Professor Kukui|Kukui Hakase;146667 Goh|Gou',
  '167619 Marnie|Mary;159784 Bea|Saitou;184614 Raihan|Kibana;148260 Chloe Cerise|Koharu Sakuragi',
  '159780 Leon|Dande;159783 Allister|Onion;155650 Scorbunny|Hibanny;190467 Piers|Nezu',
  '35525 Cilan|Dent;177020 Axew|Kibago;177025 Pansage|Yanappu;49741 Elesa|Kamitsure',
  '176871 Oshawott|Mijumaru;56383 Skyla|Fuuro;37492 Bianca|Bel',
  // Yu-Gi-Oh!
  '1375 Yami Yugi|Yami Yuugi;1377 Joey Wheeler|Katsuya Jonouchi;1374 Yugi Muto|Yuugi Mutou;1379 Téa Gardner|Anzu Mazaki',
  '1380 Tristan Taylor|Hiroto Honda;5991 Maximillion Pegasus|Pegasus Crawford;5994 Mai Valentine|Mai Kujaku;330657 Dark Magician Girl|Black Magician Girl',
  '5990 Duke Devlin|Ryuuji Otogi;1300 Jaden Yuki|Judai Yuki;1301 Chazz Princeton|Jun Manjoume;1305 Alexis Rhodes|Asuka Tenjoin',
  '1299 Syrus Truesdale|Sho Marufuji;1306 Tyranno Hassleberry|Tyranno Kenzan;1307 Zane Truesdale|Ryou Marufuji;7586 Jesse Anderson|Johan Andersen',
  '1303 Aster Phoenix|Edo Phoenix;12135 Jim Crocodile Cook|Jim Cook;9700 Yusei Fudo|Yusei Fudou;10236 Akiza Izinski|Aki Izayoi',
  '10812 Luna|Luca;10811 Leo|Lua;16591 Carly Carmine|Carly Nagisa;17519 Kalin Kessler|Kyosuke Kiryu',
  '39181 Tori Meadows|Kotori Mizuki;43687 Kite Tenjo|Kaito Tenjou;39182 Reginald Kastle|Ryoga Kamishiro;50285 Quattro|IV',
  '87762 Yuya Sakaki|Yuuya Sakaki;121156 Zuzu Boyle|Yuzu Hiiragi;144126 Declan Akaba|Reiji Akaba;127232 Shay Obsidian|Shun Kurosaki',
  '127224 Yuto|Yuuto;127223 Sora Perse|Sora Shiunin;127233 Yuri|Yuuri;127226 Yugo|Yuugo',
  '138949 Celina|Serena;121929 Yusaku Fujiki|Yuusaku Fujiki;121931 Varis|Ryoken Kogami;121934 Skye Zaizen|Aoi Zaizen',
  '129508 Theodore Hamilton|Takeru Homura;121938 Cal Kolter|Shouichi Kusanagi',
  // Digimon
  '1907 Tai Kamiya|Taichi Yagami;1909 Matt Ishida|Yamato Ishida;1963 Kari Kamiya|Hikari Yagami;9954 Gatomon|Tailmon',
  '1961 T.K. Takaishi|Takeru Takaishi;2277 Izzy Izumi|Koushirou Izumi;2812 Joe Kido|Jou Kido;9949 Biyomon|Piyomon',
  '17188 Wizardmon|Wizarmon;1960 Davis Motomiya|Daisuke Motomiya;16295 Veemon|V-Mon;4165 Yolei Inoue|Miyako Inoue',
  '4166 Cody Hida|Iori Hida;18444 Armadillomon|Armadimon;3540 Rika Nonaka|Ruki Makino;4168 Takato Matsuki|Takato Matsuda',
  '4167 Henry Wong|Jianliang Lee;17568 Calumon|Culumon;70825 Beelzemon|Beelzebumon;1887 Koji Minamoto|Kouji Minamoto',
  '1890 Zoe Orimoto|Izumi Orimoto;1886 Koichi Kimura|Kouichi Kimura;1891 Tommy Himi|Tomoki Himi;1889 J.P. Shibayama|Junpei Shibayama',
  '3563 Marcus Damon|Masaru Daimon;3565 Yoshi Fujieda|Yoshino Fujieda;3564 Thomas Norstein|Touma Norstein;3566 Keenan Crier|Ikuto Noguchi',
];

addDubNames(ROWS);
