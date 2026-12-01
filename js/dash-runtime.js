(function(){
  var DATA=window.__SNAP__, params={}, draws={}, onDatas=[];
  var dark=window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches;
  var colors=dark?['#7aa2f7','#e0a948','#6fcf97','#ff7b6e','#bb9af7','#7dcfff','#f7a8c4','#b5b0a6']:['#2f5fb3','#c97a12','#2f7d4f','#c2362b','#7a4fb3','#1b8aa6','#c45a8c','#7d776c'];
  function visible(el){return !el.closest('[hidden]');}
  function run(name){var fn=draws[name];document.querySelectorAll('[data-draw="'+name+'"]').forEach(function(el){if(visible(el))try{fn(el);}catch(e){console.error(name,e);}});}
  function all(){onDatas.forEach(function(f){try{f();}catch(e){console.error(e);}});Object.keys(draws).forEach(run);}
  window.dash={
    data:function(id){return DATA[id]?{status:'ok',data:DATA[id],meta:[]}:{status:'missing',data:[]};},
    draw:function(name,fn){draws[name]=fn;},
    onData:function(fn){onDatas.push(fn);},
    params:function(){return Object.assign({},params);},
    setParams:function(p){Object.assign(params,p);all();},
    resetParams:function(){params={};all();},
    setLink:function(id){try{history.replaceState(null,'','#'+id);}catch(e){}all();},
    calc:function(id,o){try{DATA[id]=o.fn.apply(null,o.inputs.map(function(i){return DATA[i]||[];}));}catch(e){console.error(id,e);}},loader:function(){},refresh:function(){},colors:colors
  };
  window.__dashRunAll=all;
  var t;window.addEventListener('resize',function(){clearTimeout(t);t=setTimeout(all,150);});
})();
