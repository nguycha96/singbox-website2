/* Public Magic theme: menu navigation generated from products already rendered by menu.js. */
(() => {
    'use strict';
    function init() {
        if(document.documentElement.dataset.sbDesign!=='magic') return;
        const grid=document.querySelector('#menuGrid');
        if(!grid)return;
        const nav=document.createElement('nav');
        nav.className='magic-menu-nav';
        nav.hidden=true;
        grid.before(nav);
        let lastSignature=null, frame=0;
        function update(){
            frame=0;
            const categories=[...grid.querySelectorAll('.menu-category')];
            const titles=categories.map(el=>el.querySelector('h3')?.textContent.trim()||'');
            const language=document.documentElement.lang==='fi'?'fi':'en';
            nav.setAttribute('aria-label',language==='fi'?'Ruokalistan kategoriat':'Menu categories');
            const signature=JSON.stringify([language,titles]);
            categories.forEach((card,i)=>{card.id='menu-category-'+(i+1);});
            if(signature===lastSignature)return;
            lastSignature=signature;
            nav.hidden=categories.length<2;
            const links=categories.map((card,i)=>{
                const a=document.createElement('a');
                a.href='#'+card.id;a.textContent=titles[i];
                return a;
            }).filter(a=>a.textContent);
            nav.replaceChildren(...links);
        }
        const schedule=()=>{if(!frame)frame=requestAnimationFrame(update);};
        new MutationObserver(schedule).observe(grid,{subtree:true,childList:true,characterData:true});
        new MutationObserver(schedule).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
        update();
    }
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
    else init();
})();