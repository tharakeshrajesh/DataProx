const express = require('express');
const fetch = require('node-fetch').default;
const { URL } = require('url');

const app = express();

app.use(express.static('public'));

const injectedScript = `
<script>
(function() {
    const base = location.origin;
    function stripElement(el) {
        if(el.tagName==='IMG') el.src='';
        if(el.tagName==='VIDEO') {
            el.src='';
            el.querySelectorAll('source').forEach(s=>s.src='');
        }
        if(el.hasAttribute('src')) {
            let src=el.getAttribute('src');
            if(src && !src.startsWith('data:')) el.setAttribute('src','/proxy?url='+encodeURIComponent(new URL(src,base).href));
        }
        if(el.hasAttribute('href')) {
            let href=el.getAttribute('href');
            if(href && !href.startsWith('#') && !href.startsWith('mailto:')) el.setAttribute('href','/proxy?url='+encodeURIComponent(new URL(href,base).href));
        }
    }
    document.querySelectorAll('img, video, a, link, iframe, script').forEach(stripElement);
    new MutationObserver(muts=>{
        muts.forEach(m=>{
            m.addedNodes.forEach(node=>{
                if(node.nodeType!==1) return;
                stripElement(node);
                node.querySelectorAll && node.querySelectorAll('img, video, a, link, iframe, script').forEach(stripElement);
            });
        });
    }).observe(document.body,{childList:true,subtree:true});
})();
</script>
`;

function strip(body, base) {
    
    body = body.replace(/<img\b([^>]*)>/gi, (_, attrs) => {
        let newAttrs = attrs.replace(/\bsrc=(["']?).*?\1/, '')
                            .replace(/\balt=(["']?).*?\1/, '');
        return `<img${newAttrs} src="" alt="Image removed">`;
    });

    
    body = body.replace(/<video\b([^>]*)>([\s\S]*?)<\/video>/gi, (_, attrs, inner) => {
        let newAttrs = attrs.replace(/\bsrc=(["']?).*?\1/, '')
                            .replace(/\bposter=(["']?).*?\1/, '');
                            
        let cleanedInner = inner.replace(/<source\b([^>]*)\bsrc=(["']?).*?\2([^>]*)>/gi, '<source$1 src=""$3>');
        
        newAttrs += ' poster=""';
        
        return `<video${newAttrs}>${cleanedInner}[Video removed]</video>`;
    });

    body = body.replace(/(href|src)=["'](?!https?:|data:|mailto:|#)([^"']+)["']/gi, (_, attr, link) => {
        let absoluteUrl;
        try { absoluteUrl = new URL(link, base).href; } catch { absoluteUrl = link; }
        return `${attr}="/proxy?url=${encodeURIComponent(absoluteUrl)}"`;
    });

    body = body.replace(/(href|src)=["'](https?:\/\/[^"']+)["']/gi, (_, attr, link) => {
        return `${attr}="/proxy?url=${encodeURIComponent(link)}"`;
    });

    body = body.replace('</body>', injectedScript + '</body>');

    return body;
}

app.get('/proxy', async (req, res) => {
    const target = req.query.url;
    if (!target) return res.status(400).send("No no no.");

    const headers = '';

    if (req.query.cookies) {
        headers['Cookie'] = req.query.cookies;
    }

    try {
        const r = await fetch(target, {headers : headers}, { redirect: 'follow'});
        let body = await r.text();
        const contentType = r.headers.get('content-type') || '';

        if (contentType.includes('text/html')) {
            const base = new URL(target);
            body = strip(body, base);
    }

    res.set('Content-Type', contentType);
    res.send(body);

    } catch (err) {
        return res.status(500).send("idk breh, something went wrong, here it is:<br><br>"+err);
    }

})

app.listen(3000, () => {
    console.log("Proxy on port 3000")
})
