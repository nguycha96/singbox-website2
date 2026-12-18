/* Shared visual theme selection for the public home, booking and menu pages. */
(() => {
    const requested = new URLSearchParams(location.search).get('design');
    const design = requested === 'classic' || requested === 'cinema' ? requested : 'magic';
    const page = document.currentScript.dataset.page;
    document.documentElement.dataset.sbDesign = design;
    document.documentElement.dataset.sbPage = page;
    const css = href => {const link=document.createElement('link');link.rel='stylesheet';link.setAttribute('blocking','render');link.href=href;document.head.appendChild(link);};
    const script = src => {const tag=document.createElement('script');tag.src=src;document.head.appendChild(tag);};
    if(page === 'home' && design !== 'classic') {
        css('style-cinema-preview.css?v=3');
        if(design === 'magic') {
            css('style-magic-preview.css?v=3');
            script('magic-preview.js?v=3');
        }
    }
    if(page !== 'home' && design === 'magic') {
        css('style-magic-pages.css?v=4');
        script('magic-pages.js?v=1');
    }
    // Preserve comparison modes when following local public-page links.
    if(design !== 'magic') document.addEventListener('DOMContentLoaded',()=>{
        document.querySelectorAll('a[href]').forEach(a=>{
            const href=a.getAttribute('href');
            if(!/^(?:index|booking|menu)\.html(?:[?#]|$)/.test(href))return;
            const url=new URL(href,location.href);
            url.searchParams.set('design',design);
            a.href=url.href;
        });
    },{once:true});
})();