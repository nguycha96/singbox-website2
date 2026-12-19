/* SiNG BOX | Magic preview. No dependencies or network calls. */
(() => {
    'use strict';
    if (document.documentElement.dataset.sbDesign !== 'magic') return;
    const run = () => {
        const reduced = matchMedia('(prefers-reduced-motion: reduce)');
        const hero = document.querySelector('.hero');
        if (hero) {
            hero.classList.add('magic-hero');
            const glow = document.createElement('div');
            glow.className = 'magic-illumination';
            glow.setAttribute('aria-hidden','true');
            const canvas = document.createElement('canvas');
            canvas.className = 'magic-ribbon';
            canvas.setAttribute('aria-hidden','true');
            hero.append(glow,canvas);
            const context = canvas.getContext('2d');
            let w = 0, h = 0, dpr = 1, inView = true, frame = 0, previous = 0;
            let mx = .68, my = .48, lastX = .68, lastY = .48;
            let px = .68, py = .48;
            const points = Array.from({length:28},(_, i) => ({
                x: ((i * .61803398875) % 1),
                y: ((i * .38196601125 + .16) % 1),
                phase: i * 1.77, radius: .55 + (i % 5) * .22
            }));
            function resize() {
                const b = hero.getBoundingClientRect();
                w = b.width; h = b.height;
                dpr = Math.min(1.5,devicePixelRatio || 1);
                canvas.width = Math.max(1,Math.round(w*dpr));
                canvas.height = Math.max(1,Math.round(h*dpr));
                if (context) context.setTransform(dpr,0,0,dpr,0,0);
            }
            function draw(now) {
                frame = 0;
                if (!inView || document.hidden || reduced.matches || !context) return;
                if (now - previous >= 32) {
                    previous = now;
                    const t = now * .00045;
                    px += (mx-px)*.075; py += (my-py)*.075;
                    // Keep the content area quiet; the ribbon emerges from the photo.
                    context.clearRect(0,0,w,h);
                    const compact = w < 650, start = compact ? .15 : .39;
                    const yBase = compact ? .4 : .84;
                    const yWave = (u, n) => h*(yBase + .055*Math.sin(u*7.9-t+n*.23) + .019*Math.sin(u*16+t*1.35+n*.5) + (py-.48)*.055) - Math.sin(Math.PI*u)*h*.035;
                    const gradient = context.createLinearGradient(w*start,0,w,0);
                    gradient.addColorStop(0,'rgba(226,187,115,0)');
                    gradient.addColorStop(.24,'rgba(226,187,115,.3)');
                    gradient.addColorStop(.63,'rgba(255,73,157,.75)');
                    gradient.addColorStop(.86,'rgba(255,190,101,.66)');
                    gradient.addColorStop(1,'rgba(255,84,159,.06)');
                    context.lineCap = 'round';
                    for (let n=0;n<3;n++) {
                        context.beginPath();
                        for (let i=0;i<=100;i++) {
                            const u=i/100, x=w*(start+(1-start)*u);
                            const y=yWave(u,n) + n*5;
                            i===0 ? context.moveTo(x,y) : context.lineTo(x,y);
                        }
                        context.strokeStyle=gradient;
                        context.lineWidth=n===0?1.35:.8;
                        context.globalAlpha=n===0?.8:.24;
                        context.shadowColor='#ff4fa6'; context.shadowBlur=n===0?9:0;
                        context.stroke();
                    }
                    context.shadowBlur=0; context.globalAlpha=1;
                    const count=compact?13:points.length;
                    for(let i=0;i<count;i++) {
                        const p=points[i], u=(p.x+t*.033)%1;
                        const x=w*(start+(1-start)*u);
                        const y=yWave(u,1) - h*(.026 + p.y*.22) + Math.sin(t*1.4+p.phase)*10;
                        const alpha=(.15+.45*(.5+.5*Math.sin(t*1.8+p.phase)))*Math.sin(Math.PI*u);
                        context.globalAlpha=alpha;
                        context.fillStyle = i%4===0?'#ff8bc4':'#f9d895';
                        context.shadowColor=context.fillStyle; context.shadowBlur=7;
                        context.beginPath(); context.arc(x,y,p.radius,0,Math.PI*2); context.fill();
                        if(i%9===0){context.fillRect(x-3,y-.35,6,.7);context.fillRect(x-.35,y-3,.7,6);}
                    }
                    context.globalAlpha=1; context.shadowBlur=0;
                }
                frame=requestAnimationFrame(draw);
            }
            function state() {
                if (frame) { cancelAnimationFrame(frame); frame=0; }
                if (reduced.matches || document.hidden || !inView) {
                    if(context) context.clearRect(0,0,w,h);
                    hero.style.setProperty('--magic-dx','0px');
                    hero.style.setProperty('--magic-dy','0px');
                } else if(context) frame=requestAnimationFrame(draw);
            }
            function position(x,y) {
                mx=x; my=y;
                if (reduced.matches) return;
                if (Math.abs(lastX-x)+Math.abs(lastY-y)<.012) return;
                lastX=x;lastY=y;
                hero.style.setProperty('--magic-x', (x*100).toFixed(1)+'%');
                hero.style.setProperty('--magic-y', (y*100).toFixed(1)+'%');
                hero.style.setProperty('--magic-dx', ((.5-x)*29).toFixed(1)+'px');
                hero.style.setProperty('--magic-dy', ((.5-y)*21).toFixed(1)+'px');
            }
            hero.addEventListener('pointermove',e=>{
                if(e.pointerType!=='mouse' || reduced.matches)return;
                const b=hero.getBoundingClientRect();
                position(Math.max(0,Math.min(1,(e.clientX-b.left)/b.width)),Math.max(0,Math.min(1,(e.clientY-b.top)/b.height)));
            },{passive:true});
            hero.addEventListener('pointerleave',()=>position(.68,.48),{passive:true});
            if('ResizeObserver' in window) new ResizeObserver(resize).observe(hero);
            else window.addEventListener('resize',resize,{passive:true});
            if('IntersectionObserver' in window) new IntersectionObserver(entries=>{
                inView=entries[0].isIntersecting; state();
            },{threshold:0}).observe(hero);
            document.addEventListener('visibilitychange',state);
            reduced.addEventListener?.('change',state);
            resize();state();
        }
        // Light sweeps travel along the seams between chapters as the visitor scrolls.
        // This is decorative and never hides the section content or intercepts clicks.
        const sceneNodes = [...document.querySelectorAll('main > section:not(.hero)')];
        const header = document.querySelector('.site-header');
        const progress = document.createElement('div');
        progress.className = 'magic-scroll-progress';progress.setAttribute('aria-hidden','true');
        if(header)header.appendChild(progress);
        const scenes = sceneNodes.map(section=>{
            section.classList.add('magic-scene');
            const seam=document.createElement('div');
            seam.className='magic-scene-seam';seam.setAttribute('aria-hidden','true');
            section.prepend(seam);
            return {section,seam};
        });
        let sceneFrame=0;
        function updateScenes(){
            sceneFrame=0;
            const y=window.scrollY, vh=window.innerHeight;
            const max=document.documentElement.scrollHeight-vh;
            progress.style.setProperty('--reading-progress',max>0?Math.max(0,Math.min(1,y/max)):0);
            if(reduced.matches)return;
            scenes.forEach(({section,seam})=>{
                const top=section.getBoundingClientRect().top;
                if(top < -150 || top > vh+150){seam.style.setProperty('--seam-strength','0');return;}
                const p=Math.max(0,Math.min(1,(vh-top)/(vh*.95)));
                const strength=Math.sin(Math.PI*p);
                seam.style.setProperty('--seam-x',(p*120-10).toFixed(1)+'%');
                seam.style.setProperty('--seam-strength',strength.toFixed(3));
            });
        }
        const sceneSchedule=()=>{if(!sceneFrame)sceneFrame=requestAnimationFrame(updateScenes);};
        window.addEventListener('scroll',sceneSchedule,{passive:true});
        window.addEventListener('resize',sceneSchedule,{passive:true});
        window.addEventListener('load',sceneSchedule,{once:true});
        reduced.addEventListener?.('change',sceneSchedule);
        if('ResizeObserver' in window)new ResizeObserver(sceneSchedule).observe(document.querySelector('main'));
        sceneSchedule();
        // Enhance the existing live room cards. No duplicate data source:
        // the website can replace these cards with active rooms from Supabase.
        const grid=document.querySelector('#rooms .room-grid');
        if(!grid)return;
        const stage=document.createElement('div');
        stage.className='magic-stage';stage.hidden=true;stage.id='magic-room-stage';
        stage.innerHTML='<div class="magic-stage-photos"><img class="magic-stage-photo" alt=""><img class="magic-stage-photo" alt=""></div><div class="magic-stage-veil" aria-hidden="true"></div><div class="magic-light-sweep" aria-hidden="true"></div><div class="magic-stage-copy"><div aria-live="polite"><h3 class="magic-stage-name"></h3><div class="magic-room-meta"><span></span><span></span></div></div><a class="magic-stage-link" href="booking.html"><span></span><span aria-hidden="true">→</span></a></div>';
        const label=document.createElement('p');
        label.className='magic-select-label';label.hidden=true;label.id='magic-room-select-label';
        grid.before(stage,label);
        const shots=[...stage.querySelectorAll('.magic-stage-photo')];
        const title=stage.querySelector('.magic-stage-name');
        const meta=[...stage.querySelectorAll('.magic-room-meta span')];
        const booking=stage.querySelector('.magic-stage-link span');
        let chosen=null, chosenName='', currentSource='', lastShot=-1, version=0, pending=0, updateId=0;
        const colors=['#e3bf7b','#f17cb4','#83cbaf','#dcc192'];
        // Match the booking button to each named room, even if the room order changes.
        const bookingColors=new Map([['hongdae','#54a3ff'],['gangnam','#36c88c'],['seoul','#ff008c']]);
        const fi=()=>document.documentElement.lang==='fi';
        const cards=()=>[...grid.querySelectorAll('.room-card')].filter(c=>c.style.display!=='none' && !c.hidden);
        const name=c=>c?.querySelector('h3')?.textContent.trim() || '';
        function updateImage(src,alt) {
            if(src===currentSource)return;
            currentSource=src;const token=++version;
            if(!src) {
                shots.forEach(img=>{img.classList.remove('is-active');img.alt='';});
                lastShot=-1;return;
            }
            const next=lastShot===0?1:0, incoming=shots[next];
            incoming.classList.remove('is-active');
            incoming.alt='';
            const finish=()=>{
                if(token!==version || !incoming.naturalWidth)return;
                for(const img of shots){img.classList.toggle('is-active',img===incoming);img.alt=img===incoming?alt:'';}
                lastShot=next;
                if(!reduced.matches){
                    stage.classList.remove('is-changing');
                    void stage.offsetWidth;
                    stage.classList.add('is-changing');
                }
            };
            incoming.onload=finish;
            incoming.onerror=()=>{
                if(token!==version)return;
                shots.forEach(img=>{img.classList.remove('is-active');img.alt='';});
                lastShot=-1;
            };
            incoming.src=src;
            if(incoming.complete && incoming.naturalWidth)finish();
        }
        function select(card) {
            if(!card)return;
            const available=cards();
            if(!available.includes(card))return;
            chosen=card;chosenName=name(card);
            const photo=card.querySelector('.room-image img');
            title.textContent=chosenName;
            meta[0].textContent=card.querySelector('.room-capacity')?.textContent.trim() || '';
            meta[1].textContent=card.querySelector('.room-price')?.textContent.trim().replace(/\s+/g,' ') || '';
            booking.textContent=fi()?'Varaa huone':'Book a room';
            label.textContent=fi()?'Valitse huone':'Choose a room';
            stage.style.setProperty('--room-accent',colors[available.indexOf(card)%colors.length]);
            stage.style.setProperty('--room-booking-accent',bookingColors.get(chosenName.toLowerCase()) || 'var(--room-accent)');
            updateImage(photo?.getAttribute('src') || '',photo?.alt || chosenName);
            available.forEach(c=>{
                const selected=c===card;
                c.classList.toggle('is-selected',selected);
                const button=c.querySelector('.magic-room-button');
                if(button){
                    button.setAttribute('aria-pressed',String(selected));
                    button.setAttribute('aria-label',(fi()?'Näytä huone: ':'View room: ')+name(c));
                }
            });
        }
        function refresh(){
            updateId=0;
            const available=cards();
            if(!available.length){
                stage.hidden=true;label.hidden=true;grid.classList.remove('magic-room-controls');
                return;
            }
            available.forEach(c=>{
                if(c.querySelector('.magic-room-button'))return;
                const button=document.createElement('button');
                button.type='button';button.className='magic-room-button';
                button.setAttribute('aria-controls',stage.id);
                button.addEventListener('click',()=>select(c));
                c.appendChild(button);
            });
            grid.classList.add('magic-room-controls');
            stage.hidden=false;label.hidden=false;
            // Gangnam is the initial featured room; keep any subsequent visitor selection.
            select(available.includes(chosen) ? chosen
                : available.find(c=>name(c).toLowerCase()===chosenName.toLowerCase())
                || available.find(c=>name(c).toLowerCase()==='gangnam')
                || available[0]);
        }
        function schedule(){if(!updateId)updateId=requestAnimationFrame(refresh);}
        new MutationObserver(schedule).observe(grid,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['style','src','hidden']});
        new MutationObserver(schedule).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
        refresh();
    };
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run,{once:true});
    else run();
})();