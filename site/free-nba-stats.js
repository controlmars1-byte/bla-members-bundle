(() => {
 const search=document.querySelector('[data-free-search]');
 const input=document.getElementById('free-player-search');
 const body=document.querySelector('[data-free-rows]');
 const count=document.querySelector('[data-free-count]');
 const empty=document.querySelector('[data-free-empty]');
 if(!search||!input||!body||!count||!empty)return;
 const rows=Array.from(body.rows);
 search.hidden=false;
 input.addEventListener('input',()=>{
   const key=input.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
   let shown=0;
   rows.forEach(row=>{
     const name=row.cells[0].textContent.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
     row.hidden=!name.includes(key); if(!row.hidden)shown++;
   });
   count.textContent=shown+' '+(shown===1?'player':'players');
   empty.hidden=shown!==0;
 });
})();
