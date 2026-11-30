'use strict';
// Public move notices carry speech plus public Ludo event metadata — never
// engine.view(), private hands, answers or drawn cards.
function moveNoticeDetails(type,result){
  const applied=Array.isArray(result?.appliedMoves)?result.appliedMoves
    :Array.isArray(result?.applied)?result.applied.filter(x=>x&&x.moved):[];
  const last=applied.at(-1)||null;
  const captured=!!(result?.captured||result?.capture||(Array.isArray(last?.captured)?last.captured.length>0:false));
  const cue=type==='start'?'start':(captured?'capture':(result?.won?'win':(result?.cue||last?.cue||(type==='roll'?'roll':type==='move'?'move':'turn'))));
  return {
    cue:String(cue),
    captured,
    rolled:Number.isInteger(result?.rolled)?result.rolled:(Number.isInteger(result?.roll)?result.roll:null),
    rollSpeech:String(result?.rollSpeech||''),
    announcement:String(result?.announcement||''),
    fromSquare:String(last?.fromSquare||result?.fromSquare||''),
    toSquare:String(last?.toSquare||result?.toSquare||''),
    appliedMoves:applied.map(x=>({piece:Number(x.piece)||0,roll:Number(x.roll)||0,from:Number(x.from??-1),to:Number(x.to??-1),captured:!!(Array.isArray(x.captured)?x.captured.length:false),cue:String(x.cue||''),fromSquare:String(x.fromSquare||''),toSquare:String(x.toSquare||''),announcement:String(x.announcement||'')}))
  };
}
module.exports={moveNoticeDetails};
