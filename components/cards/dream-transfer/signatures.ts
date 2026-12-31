'use strict';
// Each signature is a small, independent animated SVG. No game state, audio or external dependencies.
// Coordinates are normalized to the original 1024×1536 artwork; keep the player and card text untouched.
type Signature={period:number;color:string;color2:string;kind:string;lines:string[];rings?:[number,number,number,number][];sparks:[number,number,number][]};
const SIGS:Record<string,Signature>={
 raphinha:{period:4, color:'#d8f5ff', color2:'#77b7ff', kind:'web',
  lines:[
   'M345 535 C290 510 244 484 195 458 S90 414 26 383',
   'M345 535 C280 547 230 560 174 595 S79 655 20 683',
   'M345 535 C270 583 206 657 157 723 S72 827 24 887',
   'M345 535 C267 515 193 519 129 506 S62 493 23 490',
   'M265 507 Q247 534 247 553 Q213 583 202 637',
   'M191 456 Q176 493 174 515 Q150 557 154 607 Q135 654 129 762',
   'M113 423 Q100 457 92 498 Q71 554 86 623 Q62 710 66 827',
   'M50 394 Q50 444 26 488 Q9 563 25 682 Q13 755 26 882'
  ],
  sparks:[[345,535,9],[313,520,3],[270,507,3],[195,458,3],[174,595,4],[157,723,3],[92,498,3],[66,827,3]]},
 mbappe:{period:5.4,color:'#fff0af',color2:'#e7ba55',kind:'rays',
  lines:['M34 1010 C100 825 105 676 182 560','M45 1158 C119 1054 124 944 175 875','M990 1130 C900 1030 906 895 844 808','M975 580 C915 577 880 610 847 681'],
  rings:[[130,668,45,115],[895,810,50,125]],sparks:[[135,780,6],[89,895,3],[177,576,3],[945,958,5],[885,806,3],[925,649,4]]},
 courtois:{period:4.7,color:'#b3f2ff',color2:'#56baff',kind:'save',
  lines:['M679 720 C780 636 916 658 1001 746','M692 961 C789 1049 935 1035 1008 938','M743 700 Q851 625 990 702'],
  rings:[[833,814,155,158],[833,814,179,187]],sparks:[[843,640,5],[679,746,6],[967,681,4],[992,936,6],[833,1012,5],[701,955,4]]},
 cucurella:{period:4.9,color:'#e6abff',color2:'#8857ff',kind:'electric',
  lines:['M92 998 L120 959 97 930 136 885 109 854 145 816','M884 1037 L947 999 912 960 963 904 935 860','M62 680 L103 628 75 581 121 526 101 484','M982 489 L935 537 970 580 921 640'],
  rings:[[155,1030,72,72],[877,1024,73,73]],sparks:[[156,963,7],[102,895,5],[90,630,3],[912,987,7],[953,903,5],[970,537,4]]},
 yamal:{period:5.3,color:'#ff5d83',color2:'#79d1ff',kind:'ribbons',
  lines:['M326 1098 C347 979 409 900 525 859 S811 792 993 654','M29 756 C198 708 296 718 419 798 S682 950 978 1039','M326 1110 C407 1010 481 983 564 929'],
  rings:[[515,771,46,46]],sparks:[[347,1022,5],[411,922,4],[801,792,4],[927,700,5],[179,726,4],[879,1011,5]]},
 kane:{period:4.6,color:'#ffcb80',color2:'#ff6e44',kind:'strike',
  lines:['M525 1223 Q646 1185 725 1115 T993 908','M547 1231 Q707 1201 796 1121 T990 1022','M675 1172 Q820 1160 987 1051'],
  rings:[[790,1105,132,91]],sparks:[[565,1188,6],[609,1164,4],[688,1192,4],[787,1004,4],[932,966,5],[986,1056,3]]},
 secret:{period:4.8,color:'#fff5cc',color2:'#81cfff',kind:'rays',
  lines:['M809 860 Q884 816 966 692','M820 867 Q914 857 995 809','M807 879 Q912 914 993 975','M807 888 Q854 989 957 1092','M36 1102 Q114 1005 262 947','M38 1153 Q130 1080 309 1033'],
  rings:[[800,859,44,55],[800,859,90,100]],sparks:[[815,843,8],[884,794,4],[936,717,3],[933,855,5],[951,943,4],[883,985,4],[99,1045,3],[177,995,4]]},
 bellingham:{period:5.7,color:'#fff3c9',color2:'#f3ca74',kind:'stadium',
  lines:['M29 402 Q177 415 268 523 T347 741','M997 400 Q855 415 757 523 T682 740','M33 463 Q172 485 218 611','M991 464 Q859 485 803 611'],
  rings:[[95,420,75,47],[927,420,75,47]],sparks:[[32,406,5],[84,418,7],[258,550,4],[973,406,5],[926,418,7],[763,550,4]]}
};
export function signatureSVG(key:string):string{
 const s=SIGS[key];if(!s)return '';
 const lines=s.lines.map((d,i)=>{
   let delay=s.kind==='web'?(i<4?i*.025:.16+(i-4)*.045):i*.06;
   let color=s.kind==='web'?s.color: i%2?s.color2:s.color;
   let width=s.kind==='web'?(i<4?4.1:2.9):s.kind==='electric'?5:5.5;
   return '<g style="--delay:'+delay+'s;--line:'+color+'"><path class="sig-trail sig-halo" pathLength="1" d="'+d+'" stroke-width="'+(width*2.7)+'"/><path class="sig-trail sig-core" pathLength="1" d="'+d+'" stroke-width="'+width+'"/></g>';
 }).join('');
 const rings=(s.rings||[]).map(([x,y,rx,ry],i)=>'<ellipse class="sig-ring" cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" style="--delay:'+(i*.15)+'s;--line:'+(i%2?s.color2:s.color)+'"/>').join('');
 const sparks=s.sparks.map(([x,y,r],i)=>'<circle class="sig-spark" cx="'+x+'" cy="'+y+'" r="'+r+'" style="--delay:'+(i*.045)+'s;--line:'+(i%2?s.color2:s.color)+'"/>').join('');
 const pulse=s.kind==='web'?'<g class="web-pulse"><circle cx="345" cy="535" r="31" fill="none" stroke="'+s.color+'" stroke-width="4"/><circle cx="345" cy="535" r="9" fill="#ffffff"/></g>':'';
 return '<svg class="sig-svg sig-'+s.kind+'" style="--period:'+s.period+'s" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1536" preserveAspectRatio="none" aria-hidden="true">'+rings+lines+sparks+pulse+'</svg>';
}
