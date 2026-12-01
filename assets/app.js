/* 公共藝術檔案 — 檢索與每日情報 */
(function () {
  'use strict';

  var REGION_ORDER = ['全球', '西方', '東亞', '南亞/中東', '非洲', '拉丁美洲', '大洋洲'];
  var CAT_ORDER = ['公開徵件', '國際展覽', '藝術家', '作品/展覽', '藝術節', '機構', '平台', '媒體/資料庫'];
  var MEDIA_ORDER = ['雕塑', '裝置', '地景/大地藝術', '光/影像/投影', '數位/互動', '聲音/霧/水', '壁畫/街頭', '社會參與', '建築/場域', '紀念性公共藝術', '平台/策展'];
  var STATUS_ORDER = ['官方來源', '可信二手來源', '追蹤'];

  var DATA = [];
  var MAP_WORKS = {};
  var META = {};
  var state = {
    q: '',
    tier: '全部',
    region: '全部',
    cat: '全部',
    media: '全部',
    status: '全部',
    sort: 'updated',
    kind: '', site: '', method: '', era: '', country: '', city: '', currency: '', budgetBand: '', quality: ''
  };
  var lastFocus = null;

  function $(s) { return document.querySelector(s); }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function toArray(value) {
    if (Array.isArray(value)) return value.filter(Boolean);
    if (!value) return [];
    return String(value).split(/[、,，]/).map(function (v) { return v.trim(); }).filter(Boolean);
  }

  function text(value, fallback) {
    var s = String(value == null ? '' : value).trim();
    return s || fallback || '';
  }

  function parseDate(value) {
    if (!value) return 0;
    var t = new Date(value).getTime();
    return Number.isFinite(t) ? t : 0;
  }

  function displayDate(value) {
    if (!value) return '未標記';
    return String(value).slice(0, 10);
  }

  function versionDate(value) {
    var raw = String(value || '');
    var match = raw.match(/\d{4}-\d{2}-\d{2}/);
    if (match) return match[0];
    var compact = raw.match(/(\d{4})(\d{2})(\d{2})/);
    return compact ? compact[1] + '-' + compact[2] + '-' + compact[3] : '';
  }

  function cityKeywords(raw) {
    var source = [raw.country, raw.name, raw.works].join(' ');
    var known = [
      'Berlin','Nürnberg','Augsburg','Trier','Wittenberg','Oberpfaffenhofen','Görlitz',
      'Klagenfurt','Tirol','San Francisco','Solana Beach','Fairfax','New York','Brooklyn',
      'Los Angeles','London','Vancouver','Toronto','Copenhagen','Minneapolis','Seattle',
      'San Sebastián','Capalbio','Münster','Taiwan','台灣','台中','臺中'
    ];
    var found = known.filter(function (city) { return source.toLowerCase().indexOf(city.toLowerCase()) >= 0; });
    String(raw.country || '').split('/').slice(1).forEach(function (part) {
      part.split(/[、,，]/).forEach(function (place) {
        var clean = place.trim();
        if (clean && clean.length <= 32) found.push(clean);
      });
    });
    var aliases = {'柏林':'Berlin','紐約':'New York','纽约':'New York','倫敦':'London','伦敦':'London','溫哥華':'Vancouver','多倫多':'Toronto','哥本哈根':'Copenhagen','明尼亞波利斯':'Minneapolis','西雅圖':'Seattle','舊金山':'San Francisco','洛杉磯':'Los Angeles'};
    Object.keys(aliases).forEach(function (alias) {
      if (source.indexOf(alias) >= 0) found.push(aliases[alias]);
    });
    if (/JFK|LaGuardia/.test(source) && found.indexOf('New York') < 0) found.push('New York');
    if (/KÖR Tirol|Kunst am Bau/.test(source)) found.push('德語區公共藝術');
    return Array.from(new Set(found));
  }

  function isExpired(raw) {
    if (!raw.deadline) return false;
    var deadline = new Date(raw.deadline).getTime();
    return Number.isFinite(deadline) && deadline <= Date.now();
  }

  function deadlineText(value) {
    if (!value) return '';
    var date = String(value).slice(0, 10).replace(/-/g, '.');
    return date ? '截止 ' + date : '';
  }

  function parseName(e) {
    var name = text(e.name);
    var m = name.match(/^(\d{1,3})[｜|.．、\-\s]+([^｜|]+)(?:[｜|](.+))?$/);
    if (m) return { rank: m[1].padStart(2, '0'), main: m[2].trim(), sub: text(m[3]) };
    return { rank: '', main: name, sub: '' };
  }

  function glyphChar(name) {
    var t = text(name, '檔');
    for (var i = 0; i < t.length; i++) {
      if (/[\u3400-\u9FFF]/.test(t[i])) return t[i];
    }
    return t[0].toUpperCase();
  }

  function normalizeEntry(raw, index) {
    var media = toArray(raw.media);
    var parsed = parseName(raw);
    var website = text(raw.website) || text(raw.officialUrl) || text(raw.source);
    var workPage = text(raw.workPage) || text(raw.imagePage);
    var photo = text(raw.photo) || text(raw.image);
    var comment = text(raw.comment) || text(raw.summary) || text(raw.shortReview) || text(raw.description);
    var artistStatement = text(raw.artistStatement) || text(raw.creatorStatement);
    var artistStatementSource = text(raw.artistStatementSource) || text(raw.creatorStatementSource);
    var classicImage = text(raw.classicImage) || text(raw.image);
    var links = [website, workPage, photo].filter(Boolean);
    var updated = text(raw.updated) || text(raw.lastEdited) || text(raw.createdTime);
    var entry = {
      id: text(raw.id, 'entry-' + index),
      name: text(raw.name, '未命名條目'),
      category: text(raw.category, '未分類'),
      tier: text(raw.tier, '經典檔案庫'),
      region: text(raw.region, '全球'),
      country: text(raw.country, '未標記地點'),
      media: media.length ? media : ['未標記媒介'],
      works: text(raw.works),
      comment: text(comment, '尚未寫入重點短評。'),
      artistStatement: artistStatement,
      artistStatementSource: artistStatementSource,
      website: website,
      workPage: workPage,
      photo: photo,
      images: Array.isArray(raw.images) ? raw.images.filter(function (x) { return x && /^https?:\/\//i.test(x.url || ''); }).map(function (x) {
        return { url: text(x.url), caption: text(x.caption), credit: text(x.credit), kind: text(x.kind), sourceUrl: /^https?:\/\//i.test(x.sourceUrl||'') ? text(x.sourceUrl) : '' };
      }) : [],
      gallerySourceName: text(raw.gallerySourceName),
      caseFacts: Array.isArray(raw.caseFacts) ? raw.caseFacts.filter(function(r){return Array.isArray(r)&&r.length===2;}).map(function(r){return r.map(function(v){return text(v);});}) : [],
      caseSections: Array.isArray(raw.caseSections) ? raw.caseSections.map(function(s){return {title:text(s.title),paragraphs:toArray(s.paragraphs)};}) : [],
      researchSources: Array.isArray(raw.researchSources) ? raw.researchSources.filter(function(s){return /^https?:\/\//i.test(s.url||'');}).map(function(s){return {label:text(s.label),url:text(s.url)};}) : [],
      notionUrl: /^https:\/\//i.test(raw.notionUrl||'') ? text(raw.notionUrl) : '',
      imageRights: text(raw.imageRights),
      imageDisplayPolicy: text(raw.imageDisplayPolicy),
      imageSourceUrl: text(raw.imageSourceUrl),
      imagePhotographer: text(raw.imagePhotographer),
      imageCaption: text(raw.imageCaption),
      imageLicenseUrl: text(raw.imageLicenseUrl),
      imageFallbacks: Array.isArray(raw.imageFallbacks) ? raw.imageFallbacks.filter(function(u){return /^https?:\/\//i.test(u);}) : [],
      sourceName: text(raw.sourceName),
      sourceIssues: Array.isArray(raw.sourceIssues) ? raw.sourceIssues : [],
      classicTitle: text(raw.classicTitle),
      classicImage: classicImage,
      classicDesc: text(raw.classicDesc),
      imageCredit: text(raw.imageCredit),
      imageVerification: text(raw.imageVerification),
      accessNote: text(raw.accessNote),
      dateConflict: text(raw.dateConflict),
      termsNote: text(raw.termsNote),
      status: text(raw.status, links.length ? '可信二手來源' : '追蹤'),
      updated: updated,
      deadline: text(raw.deadline),
      deadlineLabel: text(raw.deadlineLabel) || deadlineText(raw.deadline),
      deadlineTimezone: text(raw.deadlineTimezone),
      deadlinePrecision: text(raw.deadlinePrecision),
      organizer: text(raw.organizer),
      eligibility: text(raw.eligibility),
      budget: text(raw.budget),
      applicationFee: text(raw.applicationFee),
      exhibitionType: text(raw.exhibitionType),
      exhibitionStatus: text(raw.exhibitionStatus),
      startDate: text(raw.startDate),
      endDate: text(raw.endDate),
      edition: text(raw.edition),
      curator: text(raw.curator),
      venue: text(raw.venue),
      admission: text(raw.admission),
      curatorStatement: text(raw.curatorStatement),
      curatorStatementSource: text(raw.curatorStatementSource),
      founded: text(raw.founded),
      frequency: text(raw.frequency),
      focusAreas: toArray(raw.focusAreas),
      importance: text(raw.importance),
      relatedByCity: toArray(raw.relatedByCity),
      cityKeywords: toArray(raw.cityKeywords).concat(cityKeywords(raw)).filter(function (v, i, a) { return a.indexOf(v) === i; }),
      facets: window.ArchiveTaxonomy ? window.ArchiveTaxonomy.classify(raw) : { kind:['unknown'],site:['unknown'],method:['unknown'],era:'unknown',country:'',city:'',budget:null,evidence:[] },
      rank: parsed.rank,
      displayName: parsed.main,
      subName: parsed.sub
    };
    entry.searchText = [
      entry.name, entry.displayName, entry.subName, entry.country, entry.works, entry.comment,
      entry.artistStatement,
      entry.curatorStatement, entry.exhibitionType, entry.exhibitionStatus, entry.edition,
      entry.curator, entry.venue, entry.admission, entry.startDate, entry.endDate,
      entry.founded, entry.frequency, entry.focusAreas.join(' '), entry.importance,
      entry.classicTitle, entry.classicDesc, entry.category, entry.tier, entry.region,
      entry.status, entry.media.join(' '), entry.cityKeywords.join(' '), entry.deadlineLabel
    ].join(' ').toLowerCase();
    return entry;
  }

  function countBy(list, getter) {
    return list.reduce(function (acc, item) {
      var values = getter(item);
      if (!Array.isArray(values)) values = [values];
      values.forEach(function (value) {
        if (!value) return;
        acc[value] = (acc[value] || 0) + 1;
      });
      return acc;
    }, {});
  }

  function isCompetitionEntry(entry) {
    return entry.tier === '競圖資料庫' || entry.category === '公開徵件';
  }

  function isPublicArtEntry(entry) {
    return entry.category === '作品/展覽' && entry.tier !== '公共空間案例庫' && !isCompetitionEntry(entry);
  }

  function isCrossDatabaseCityMatch(entry, candidate) {
    var crossesPublicArtAndCompetition =
      (isPublicArtEntry(entry) && isCompetitionEntry(candidate)) ||
      (isCompetitionEntry(entry) && isPublicArtEntry(candidate));
    return crossesPublicArtAndCompetition && candidate.cityKeywords.some(function (city) {
      return entry.cityKeywords.indexOf(city) >= 0;
    });
  }

  function orderedValues(counts, preferred) {
    var seen = {};
    var values = preferred.filter(function (v) {
      seen[v] = true;
      return counts[v];
    });
    Object.keys(counts).sort(function (a, b) { return a.localeCompare(b, 'zh-Hant'); }).forEach(function (v) {
      if (!seen[v]) values.push(v);
    });
    return ['全部'].concat(values);
  }

  function rankWeight(e) {
    if (e.rank) return parseInt(e.rank, 10);
    if (e.tier === '動態情報層') return 50;
    if (e.tier === '全球指標藝術節展') return 60;
    if (e.tier === '全球重要展覽') return 70;
    return 120;
  }

  function compareDefault(a, b) {
    var wa = rankWeight(a);
    var wb = rankWeight(b);
    if (wa !== wb) return wa - wb;
    var da = parseDate(a.updated);
    var db = parseDate(b.updated);
    if (da !== db) return db - da;
    return a.displayName.localeCompare(b.displayName, 'zh-Hant');
  }

  function sorted(list) {
    var copy = list.slice();
    copy.sort(function (a, b) {
      if (state.sort === 'name') return a.displayName.localeCompare(b.displayName, 'zh-Hant');
      if (state.sort === 'updated') {
        var da = parseDate(a.updated);
        var db = parseDate(b.updated);
        if (da !== db) return db - da;
        return compareDefault(a, b);
      }
      return compareDefault(a, b);
    });
    return copy;
  }

  var researchKeys = ['kind','site','method','era','country','city','currency','budgetBand','quality'];
  var researchIds = {kind:'filterKind',site:'filterSite',method:'filterMethod',era:'filterEra',country:'filterCountry',city:'filterCity',currency:'filterCurrency',budgetBand:'filterBudget',quality:'filterQuality'};
  var researchLabels = {kind:'創作形式',site:'應用場域',method:'取得／推動',era:'作品年代',country:'國家／地區',city:'城市',currency:'預算幣別',budgetBand:'預算範圍',quality:'待補資料'};
  var moneyNames = {TWD:'TWD 新臺幣',USD:'USD 美元',EUR:'EUR 歐元',GBP:'GBP 英鎊',CAD:'CAD 加幣',AUD:'AUD 澳幣',NZD:'NZD 紐幣',NOK:'NOK 挪威克朗',JPY:'JPY 日圓',KRW:'KRW 韓元',CHF:'CHF 瑞士法郎',DKK:'DKK 丹麥克朗',SEK:'SEK 瑞典克朗',SGD:'SGD 新加坡元',HKD:'HKD 港幣',PLN:'PLN 茲羅提'};
  function moneyBands(currency) {
    var cuts = currency === 'TWD' ? [0,1000000,3000000,5000000,10000000,Infinity] : currency === 'NOK' ? [0,200000,1000000,Infinity] : /JPY|KRW/.test(currency) ? [0,1000000,5000000,Infinity] : [0,25000,100000,250000,Infinity];
    if (!currency) return [];
    return cuts.slice(0,-1).map(function (n,i) { var next=cuts[i+1], label = n===0 ? next.toLocaleString('en-US')+' 以下' : !isFinite(next) ? n.toLocaleString('en-US')+' 以上' : n.toLocaleString('en-US')+' 至 '+next.toLocaleString('en-US'); return ['range:'+i,label,n,next]; });
  }
  function budgetMatch(e, value) {
    var b=e.facets.budget;
    if (!value) return true;
    if (value === 'unknown') return !b;
    if (value === 'published') return !!b;
    var band=moneyBands(state.currency).filter(function(x){return x[0]===value;})[0];
    return !!(b && band && b.currency===state.currency && b.max>=band[2] && b.min<=band[3]);
  }
  function matchesBaseResearch(e) { var q=state.q.trim().toLowerCase();return (state.tier==='全部'||e.tier===state.tier)&&(state.region==='全部'||e.region===state.region)&&(state.cat==='全部'||e.category===state.cat)&&(state.media==='全部'||e.media.indexOf(state.media)>=0)&&(state.status==='全部'||e.status===state.status)&&(!q||e.searchText.indexOf(q)>=0); }
  function matchesResearch(e, ignore) {
    var f=e.facets;
    return researchKeys.every(function (key) {
      if (key===ignore || !state[key]) return true;
      if (/^(kind|site|method)$/.test(key)) return f[key].indexOf(state[key])>=0;
      if (key==='quality') return qualityMatch(e,state[key]);
      if (key==='budgetBand') return budgetMatch(e,state[key]);
      if (key==='currency') return !!(f.budget && f.budget.currency===state[key]);
      return f[key]===state[key];
    });
  }
  function qualityMatch(e,value){var missing=e.facets.missing||[];return !value||value==='pending'&&missing.length>0||value==='complete'&&e.facets.scope==='case'&&missing.length===0||value==='profile'&&e.facets.scope==='profile'||value.indexOf('missing-')===0&&missing.indexOf(value.slice(8))>=0;}
  function pendingSummary(e){var f=e.facets,names={kind:'創作形式',site:'應用場域',method:'取得／推動方式',era:'作品年代'};return (f.missing||[]).map(function(k){return '<li><strong>'+esc(names[k])+'</strong><p>'+esc(f.missingReasons[k])+'</p></li>';}).join('');}
  function researchOptions(key) {
    var tax=window.ArchiveTaxonomy;
    if (!tax) return [];
    if (key==='quality') return [['pending','全部待補'],['missing-kind','待補創作形式'],['missing-site','待補應用場域'],['missing-method','待補取得／推動方式'],['missing-era','待補作品年代'],['complete','無待補分類（含不適用）'],['profile','藝術家／機構等介紹']];
    if (key==='kind') return tax.kinds;
    if (key==='site') return tax.sites;
    if (key==='method') return tax.methods;
    if (key==='era') return tax.eras;
    if (key==='budgetBand') return [['published','已公開金額'],['unknown','金額待補']].concat(moneyBands(state.currency));
    var values={};
    DATA.forEach(function(e){var f=e.facets,v=key==='currency'?(f.budget&&f.budget.currency):f[key];if(key==='city'&&state.country&&f.country!==state.country)return;if(v)values[v]=key==='currency'?(moneyNames[v]||v):key==='city'?(f.cityLabel||v):v;});
    return Object.keys(values).sort(function(a,b){return a.localeCompare(b,'zh-Hant');}).map(function(v){return[v,values[v]];});
  }
  function researchValueLabel(key,value) {var o=researchOptions(key).filter(function(x){return x[0]===value;})[0];return o?o[1]:value;}
  function researchSummary(e) {var f=e.facets;return ['形式 '+f.kind.map(function(v){return researchValueLabel('kind',v);}).join('、'),'場域 '+f.site.map(function(v){return researchValueLabel('site',v);}).join('、'),'推動 '+f.method.map(function(v){return researchValueLabel('method',v);}).join('、'),'年代 '+(f.year||(f.era==='not-applicable'?'無單一作品年代':'待補'))].join('；');}
  function updateResearchControls() {
    var empty={kind:'全部形式',site:'全部場域',method:'全部方式',era:'全部年代',country:'全部國家／地區',city:'全部城市',currency:'全部原幣',budgetBand:'不限預算',quality:'全部資料狀態'};
    researchKeys.forEach(function(key){var el=document.getElementById(researchIds[key]);if(!el)return;var counts={};var candidates=DATA.filter(function(e){return matchesBaseResearch(e)&&matchesResearch(e,key);});var options=researchOptions(key);if(key==='budgetBand'||key==='quality'){options.forEach(function(o){counts[o[0]]=candidates.filter(function(e){return key==='quality'?qualityMatch(e,o[0]):budgetMatch(e,o[0]);}).length;});}else{candidates.forEach(function(e){var f=e.facets,values=key==='currency'?[f.budget&&f.budget.currency]:Array.isArray(f[key])?f[key]:[f[key]];values.forEach(function(v){if(v)counts[v]=(counts[v]||0)+1;});});}el.innerHTML='<option value="">'+empty[key]+'</option>'+options.map(function(o){return '<option value="'+esc(o[0])+'">'+esc(o[1])+'（'+counts[o[0]]+'）</option>';}).join('');el.value=state[key];});
    $('#activeResearchFilters').innerHTML=researchKeys.filter(function(k){return state[k];}).map(function(k){return '<button type="button" data-clear-facet="'+k+'">'+esc(researchLabels[k])+' · '+esc(researchValueLabel(k,state[k]))+' <span aria-hidden="true">×</span><span class="sr-only">移除此條件</span></button>';}).join('');
    document.querySelectorAll('[data-research-mode]').forEach(function(b){var mode=b.dataset.researchMode;b.setAttribute('aria-pressed',String(mode==='opportunities'?state.cat==='公開徵件':state.kind===mode));});
    var url=new URL(window.location.href);researchKeys.forEach(function(k){if(state[k])url.searchParams.set(k,state[k]);else url.searchParams.delete(k);});if(url.href!==window.location.href)history.replaceState(null,'',url.pathname+url.search+url.hash);
  }
  function readResearchUrl(){var params=new URLSearchParams(window.location.search);researchKeys.forEach(function(k){var v=params.get(k)||'';if(researchOptions(k).some(function(o){return o[0]===v;}))state[k]=v;});if(state.country||state.city||state.currency||state.budgetBand||state.quality)$('#researchAdvanced').open=true;}
  function bindResearch(){researchKeys.forEach(function(k){document.getElementById(researchIds[k]).addEventListener('change',function(){state[k]=this.value;if(k==='country')state.city='';if(k==='currency'&&(/^range:/.test(state.budgetBand)||state.budgetBand==='unknown'))state.budgetBand='';if(k==='budgetBand'&&state.budgetBand==='unknown')state.currency='';apply();});});$('#activeResearchFilters').addEventListener('click',function(ev){var b=ev.target.closest('[data-clear-facet]');if(!b)return;state[b.dataset.clearFacet]='';if(b.dataset.clearFacet==='country')state.city='';if(b.dataset.clearFacet==='currency'&&/^range:/.test(state.budgetBand))state.budgetBand='';apply();});document.querySelectorAll('[data-research-mode]').forEach(function(b){b.addEventListener('click',function(){var mode=this.dataset.researchMode;if((mode==='opportunities'&&state.cat==='公開徵件')||(mode!=='opportunities'&&state.kind===mode)){resetFilters();return;}researchKeys.forEach(function(k){state[k]='';});state.tier='全部';state.region='全部';state.cat=mode==='opportunities'?'公開徵件':'作品/展覽';state.media='全部';state.status='全部';state.q='';$('#q').value='';if(mode!=='opportunities')state.kind=mode;document.querySelectorAll('#segTier button').forEach(function(x){x.classList.toggle('on',x.dataset.tier==='全部');});buildChips();apply();});});}

  function filteredList() {
    var q = state.q.trim().toLowerCase();
    return DATA.filter(function (e) {
      if (state.tier !== '全部' && e.tier !== state.tier) return false;
      if (state.region !== '全部' && e.region !== state.region) return false;
      if (state.cat !== '全部' && e.category !== state.cat) return false;
      if (state.media !== '全部' && e.media.indexOf(state.media) < 0) return false;
      if (state.status !== '全部' && e.status !== state.status) return false;
      if (!matchesResearch(e)) return false;
      if (q && e.searchText.indexOf(q) < 0) return false;
      return true;
    });
  }

  function apply() {
    var list = sorted(filteredList());
    renderGrid(list);
    renderLatest();
    var filtered = state.q || state.tier !== '全部' || state.region !== '全部' ||
      state.cat !== '全部' || state.media !== '全部' || state.status !== '全部' || researchKeys.some(function (key) { return !!state[key]; });
    updateResearchControls();
    $('#resultCount').textContent = '顯示 ' + list.length + ' / ' + DATA.length + ' 筆';
    $('#resultMeta').classList.toggle('filtered', !!filtered);
    $('#clearBtn').classList.toggle('show', !!filtered);
  }

  function statusClass(status) {
    if (status === '官方來源') return 'official';
    if (status === '可信二手來源') return 'trusted';
    return 'watch';
  }

  function imageAttributes(e){return ' data-fallbacks="'+esc(JSON.stringify(e.imageFallbacks||[]))+'" onerror="window.archivePhotoError(this)"';}
  window.archivePhotoError=function(img){
    var remaining=[];try{remaining=JSON.parse(img.dataset.fallbacks||'[]');}catch(ignore){}
    var next=remaining.shift();img.dataset.fallbacks=JSON.stringify(remaining);
    if(next&&/^https?:\/\//i.test(next)&&next!==img.src){img.src=next;return;}
    img.classList.add('image-load-failed');if(img.parentElement.classList.contains('card-media'))img.parentElement.classList.add('noimg');
  };
  function cardHTML(e, i) {
    var showImage = e.classicImage && e.imageDisplayPolicy !== 'link-only';
    var noimg = showImage ? '' : ' noimg';
    var img = showImage
      ? '<img loading="lazy" referrerpolicy="no-referrer" src="' + esc(e.classicImage) + '" alt="' + esc(e.classicTitle || e.displayName) + '"'+imageAttributes(e)+'>'
      : '';
    var rank = e.rank ? esc(e.rank) : String(i + 1).padStart(2, '0');
    var tier = e.tier === '動態情報層' ? '<em class="tiermark">動態</em>' :
      (e.tier === '競圖資料庫' ? '<em class="tiermark competition">公開徵選</em>' :
        (e.tier === '全球重要展覽' ? '<em class="tiermark exhibition">重要展覽</em>' :
          (e.tier === '全球指標藝術節展' ? '<em class="tiermark landmark">指標節展</em>' : '')));
    var cities = e.cityKeywords.length ? '<span class="city-tags">' + e.cityKeywords.slice(0, 2).map(function (city) { return '<i>#' + esc(city) + '</i>'; }).join('') + '</span>' : '';
    var cardDate = e.deadlineLabel ? e.deadlineLabel :
      (e.startDate && e.endDate ? displayDate(e.startDate) + '—' + displayDate(e.endDate) : displayDate(e.updated));

    return '<button class="card enter" style="--i:' + Math.min(i, 14) + '" data-id="' + esc(e.id) + '">' +
      '<span class="card-head">' +
        '<span class="rank">' + rank + '</span>' +
        '<span class="card-meta"><i class="st-dot ' + statusClass(e.status) + '"></i><span>' + esc(e.category) + ' · ' + esc(e.region) + '</span>' + tier + '</span>' +
      '</span>' +
      '<span class="card-media' + noimg + '">' + img +
        '<span class="card-glyph"><span>' + esc(glyphChar(e.displayName)) + '</span></span>' +
        (e.imageDisplayPolicy === 'link-only' ? '<span class="image-link-note">圖片請見來源頁</span>' : '') +
      '</span>' +
      (showImage && e.imageCredit ? '<span class="card-image-credit" title="'+esc(e.imageCredit)+'">'+esc(e.imageCredit)+'</span>' : '') +
      '<span class="card-body">' +
        '<h3 class="card-name">' + esc(e.displayName) + '</h3>' +
        (e.subName ? '<p class="card-sub">' + esc(e.subName) + '</p>' : '') +
        '<p class="card-country">' + esc(e.country) + ' · ' + esc(cardDate) + '</p>' +
        cities +
        '<p class="card-comment">' + esc(e.comment) + '</p>' +
      '</span>' +
    '</button>';
  }

  function renderGrid(list) {
    var grid = $('#grid');
    if (!list.length) {
      grid.innerHTML = '<div class="empty"><i class="dot"></i><p>沒有符合條件的條目。</p><button id="emptyReset" class="txtlink">重設篩選</button></div>';
      var er = $('#emptyReset');
      if (er) er.addEventListener('click', resetFilters);
      return;
    }
    function isGermanClassic(e) {
      if (/^全球經典/.test(e.name) || /^classic-global/.test(e.id)) return false;
      if (/^德國經典/.test(e.name) || /^classic-german/.test(e.id)) return true;
      return /德國|Germany|Deutschland/i.test(e.country);
    }
    var groups = [
      {
        id: 'global-classics',
        title: '全球經典作品',
        note: 'Global classics',
        entries: list.filter(function (e) {
          return e.tier === '經典檔案庫' && !isGermanClassic(e);
        })
      },
      {
        id: 'german-classics',
        title: '德國經典作品',
        note: 'German classics',
        entries: list.filter(function (e) {
          return e.tier === '經典檔案庫' && isGermanClassic(e);
        })
      },
      {
        id: 'landmark-events',
        title: '全球指標藝術節展',
        note: 'Landmark festivals & biennials',
        entries: list.filter(function (e) { return e.tier === '全球指標藝術節展'; })
      },
      {
        id: 'global-exhibitions',
        title: '全球重要展覽',
        note: 'Global exhibitions',
        entries: list.filter(function (e) { return e.tier === '全球重要展覽'; })
      },
      {
        id: 'dynamic-art',
        title: '動態公共藝術',
        note: 'Daily public art',
        entries: list.filter(function (e) { return e.tier === '動態情報層'; })
      },
      {
        id: 'competitions',
        title: '公開徵選',
        note: 'Open calls',
        entries: list.filter(function (e) { return e.tier === '競圖資料庫'; })
      },
      {
        id: 'publicspace-cases',
        title: '歐洲公共空間',
        note: 'PublicSpace / CCCB · 都市公共空間與設計案例',
        entries: list.filter(function (e) { return e.tier === '公共空間案例庫'; })
      }
    ];
    var cardIndex = 0;
    grid.innerHTML = groups.filter(function (group) { return group.entries.length; }).map(function (group) {
      var cards = group.entries.map(function (entry) { return cardHTML(entry, cardIndex++); }).join('');
      return '<section class="archive-group" id="' + group.id + '" aria-labelledby="' + group.id + '-title">' +
        '<header class="archive-group-head"><h2 id="' + group.id + '-title">' + group.title + '</h2>' +
        '<p>' + group.note + ' · ' + group.entries.length + '</p></header>' +
        '<div class="archive-group-grid">' + cards + '</div></section>';
    }).join('');
  }

  function renderLatest() {
    var dynamics = DATA.filter(function (e) { return e.tier === '動態情報層'; }).sort(function (a, b) {
      return parseDate(b.updated) - parseDate(a.updated) || compareDefault(a, b);
    }).slice(0, 12);
    var rail = $('#latestRail');
    if (!dynamics.length) {
      rail.innerHTML = '<div class="latest-empty">尚未建立動態情報層。</div>';
      $('#latestMeta').textContent = '目前顯示經典檔案庫。';
      return;
    }
    var latestInfo = dynamics.reduce(function (max, e) {
      return parseDate(e.updated) > parseDate(max) ? e.updated : max;
    }, '');
    var maintenanceDate = versionDate(META.backfillVersion) || displayDate(META.generatedAt);
    $('#latestMeta').textContent = '最新情報日期 ' + displayDate(latestInfo) +
      ' · 最近維護 ' + maintenanceDate + ' · 顯示最新 ' + dynamics.length + ' 筆，點按開啟詳情。';
    if (Array.isArray(META.pendingDates) && META.pendingDates.length) {
      $('#latestMeta').textContent += ' 逐日待補 ' + META.pendingDates[0] + ' 至 ' + META.pendingDates[META.pendingDates.length - 1] + '（' + META.pendingDates.length + '日）。';
    }
    var items = dynamics.map(function (e) {
      return '<button class="tk-item" data-id="' + esc(e.id) + '">' +
        '<span class="tk-tag">情報 ' + esc(e.rank || '·') + '</span>' +
        '<strong>' + esc(e.displayName) + '</strong>' +
        '<em>' + esc(e.region) + ' · ' + displayDate(e.updated) + '</em>' +
      '</button>';
    }).join('');
    var clone = items.replace(/<button /g, '<button tabindex="-1" ');
    rail.innerHTML = '<div class="tk-track" style="--tk-dur:' + (dynamics.length * 5) + 's">' +
      '<div class="tk-group">' + items + '</div>' +
      '<div class="tk-group" aria-hidden="true">' + clone + '</div>' +
    '</div>';
  }

  function resetFilters() {
    state.q = '';
    state.tier = '全部';
    state.region = '全部';
    state.cat = '全部';
    state.media = '全部';
    state.status = '全部';
    $('#q').value = '';
    researchKeys.forEach(function (key) { state[key] = ''; });
    document.querySelectorAll('#segTier button').forEach(function (b) {
      b.classList.toggle('on', b.dataset.tier === '全部');
    });
    buildChips();
    apply();
  }

  function chipRow(el, items, counts, key) {
    el.innerHTML = items.map(function (v) {
      var count = v === '全部' ? DATA.length : (counts[v] || 0);
      return '<button class="chip' + (state[key] === v ? ' on' : '') + '" data-v="' + esc(v) + '">' +
        '<span>' + esc(v) + '</span><b>' + count + '</b></button>';
    }).join('');
    el.onclick = function (ev) {
      var b = ev.target.closest('.chip');
      if (!b) return;
      state[key] = state[key] === b.dataset.v ? '全部' : b.dataset.v;
      chipRow(el, items, counts, key);
      apply();
    };
  }

  function buildChips() {
    var regionCounts = countBy(DATA, function (e) { return e.region; });
    var catCounts = countBy(DATA, function (e) { return e.category; });
    var mediaCounts = countBy(DATA, function (e) { return e.media; });
    var statusCounts = countBy(DATA, function (e) { return e.status; });
    chipRow($('#chipRegion'), orderedValues(regionCounts, REGION_ORDER), regionCounts, 'region');
    chipRow($('#chipCat'), orderedValues(catCounts, CAT_ORDER), catCounts, 'cat');
    chipRow($('#chipMedia'), orderedValues(mediaCounts, MEDIA_ORDER), mediaCounts, 'media');
    chipRow($('#chipStatus'), orderedValues(statusCounts, STATUS_ORDER), statusCounts, 'status');
  }

  function renderStats() {
    var regions = countBy(DATA, function (e) { return e.region; });
    var media = countBy(DATA, function (e) { return e.media; });
    var statuses = countBy(DATA, function (e) { return e.status; });
    var dynamics = DATA.filter(function (e) { return e.tier === '動態情報層'; });
    var latestInfo = dynamics.reduce(function (max, e) {
      return parseDate(e.updated) > parseDate(max) ? e.updated : max;
    }, '');
    var latestInfoDate = displayDate(latestInfo);
    var manifestDate = versionDate(META.backfillVersion);
    var maintenance = [META.generatedAt, META.backfillGeneratedAt, META.competitionManifestGeneratedAt, META.exhibitionManifestGeneratedAt, META.landmarkEventManifestGeneratedAt, manifestDate]
      .reduce(function (latest, candidate) { return parseDate(candidate) > parseDate(latest) ? candidate : latest; }, '');
    var maintenanceDate = displayDate(maintenance || latestInfo);
    var dynamicCount = dynamics.length;

    $('#stEntries').textContent = DATA.length;
    $('#stRegions').textContent = Object.keys(regions).length;
    $('#stMedia').textContent = Object.keys(media).length;
    $('#stSync').textContent = maintenanceDate;
    $('#syncDate').textContent = '最後資料維護 ' + maintenanceDate + ' · 最新情報 ' + latestInfoDate + ' · Notion → GitHub Pages';
    $('#dailyLead').textContent = dynamicCount
      ? '每日追蹤正在發生的委託、展覽與公共計畫。目前接入 ' + dynamicCount + ' 筆情報，最新情報日期 ' + latestInfoDate + '，最近資料維護 ' + maintenanceDate + '。'
      : '每日追蹤正在發生的委託、展覽與公共計畫，等待動態情報層寫入。';

    $('#sourceItems').innerHTML = STATUS_ORDER.map(function (status) {
      return '<span class="source-chip ' + statusClass(status) + '"><i></i>' + esc(status) + '<b>' + (statuses[status] || 0) + '</b></span>';
    }).join('');
    $('#sourceNote').textContent = META.source === 'notion-sync' ? 'Notion API 每日同步' : 'Notion 初始匯出';
  }

  function openSheet(id) {
    var e = DATA.find(function (x) { return x.id === id; });
    if (!e) return;

    var tierBadgeClass = e.tier === '全球指標藝術節展' ? 'landmark' :
      (e.tier === '全球重要展覽' ? 'exhibition' : (e.tier === '經典檔案庫' ? 'classic' : 'dyn'));
    var badges = '<span class="badge ' + tierBadgeClass + '">' + esc(e.tier) + '</span>' +
      '<span class="badge ' + statusClass(e.status) + '">' + esc(e.status) + '</span>' +
      (e.deadlineLabel ? '<span class="badge deadline">' + esc(e.deadlineLabel) + '</span>' : '') +
      (e.exhibitionStatus ? '<span class="badge exhibition-status">' + esc(e.exhibitionStatus) + '</span>' : '') +
      (e.rank && e.tier === '動態情報層' ? '<span class="badge dyn">關注度 ' + esc(e.rank) + '</span>' : '');

    var fig = e.classicImage && e.imageDisplayPolicy !== 'link-only'
      ? '<figure><img referrerpolicy="no-referrer" src="' + esc(e.classicImage) + '" alt="' + esc(e.classicTitle || e.displayName) + '"'+imageAttributes(e)+'>' +
        '<figcaption>' + [e.imageCaption || e.classicTitle, e.imageCredit].filter(Boolean).map(esc).join(' · ') + '</figcaption></figure>'
      : '';

    var galleryHtml = e.images.length
      ? '<div class="block case-photo-gallery'+(e.caseSections.length?' research-image-gallery':'')+'"><div class="block-label">'+(e.tier==='公共空間案例庫'?'官方專案照片與圖面':'作品照片與研究圖面')+' · 共 ' + e.images.length + ' 張</div>' +
        '<div class="case-photo-grid">' + e.images.slice(1).map(function (img, index) {
          return '<figure'+(/平面|剖面|配置|drawing|plan/i.test(img.kind)?' class="is-drawing"':'')+'><a href="' + esc(img.url) + '" target="_blank" rel="noopener noreferrer" title="開啟作品影像">' +
            '<img loading="lazy" referrerpolicy="no-referrer" src="' + esc(img.url) + '" alt="' + esc(img.caption || e.displayName) +
            '" onerror="this.closest(\'figure\').classList.add(\'image-load-failed\')"></a>' +
            '<figcaption><b>' + (index + 2) + '</b> ' + esc(img.caption || img.kind || '官方案例影像') +
            (img.credit && img.credit !== '未公開' ? '<span>攝影／製作：' + esc(img.credit) + '</span>' : '') + (img.sourceUrl ? '<a class="statement-source" href="'+esc(img.sourceUrl)+'" target="_blank" rel="noopener">圖像出處</a>' : '') +
            '</figcaption></figure>';
        }).join('') + '</div>' +
        '<p class="case-gallery-rights">圖像來自'+esc(e.gallerySourceName||'PublicSpace 官方專案頁')+'，著作權屬原權利人。點選影像開啟圖檔。' + esc(e.imageRights || '') + '</p></div>'
      : '';
    var works = e.works
      ? '<div class="block"><div class="block-label">代表作</div><p class="works-line">' +
        e.works.split('；').map(function (w) { return esc(w.trim()); }).join('<em>·</em>') + '</p></div>'
      : '';

    var imageDetails = e.imageCredit || e.imageVerification || e.imageRights
      ? '<div class="block"><div class="block-label">影像來源與核對</div><p>' +
        [e.imageCredit, e.imagePhotographer ? '攝影者 ' + e.imagePhotographer : '', e.imageRights, e.imageVerification].filter(Boolean).map(esc).join(' · ') + '</p>' +
        (e.imageSourceUrl ? '<a class="statement-source" href="' + esc(e.imageSourceUrl) + '" target="_blank" rel="noopener">查看原頁圖像與完整署名</a>' : '') + (e.imageLicenseUrl ? '<a class="statement-source" href="'+esc(e.imageLicenseUrl)+'" target="_blank" rel="noopener">照片授權條件</a>' : '') + '</div>'
      : '';
    var accessDetails = e.accessNote
      ? '<div class="block"><div class="block-label">參訪資訊</div><p>' + esc(e.accessNote) + '</p></div>'
      : '';
    var sourceDifferences = e.dateConflict
      ? '<div class="block"><div class="block-label">原始資料差異</div><p>' + esc(e.dateConflict) + '</p></div>'
      : '';
    var contractTerms = e.termsNote
      ? '<div class="block"><div class="block-label">徵件合約重點</div><p>' + esc(e.termsNote) + '</p></div>'
      : '';

    var mediaTags = '<div class="block"><div class="block-label">媒介類型</div><span class="tags">' +
      e.media.map(function (m) { return '<span class="tag">' + esc(m) + '</span>'; }).join('') + '</span></div>';

    var competitionDetails = e.tier === '競圖資料庫'
      ? '<div class="block"><div class="block-label">競圖資訊</div><p class="works-line">' +
        ['主辦 ' + (e.organizer || '未公開'), '資格 ' + (e.eligibility || '未公開'), '預算 ' + (e.budget || '未公開'), '申請費 ' + (e.applicationFee || '未公開'),
          '時區 ' + (e.deadlineTimezone || '未公開') + ' · ' + (e.deadlinePrecision === 'date' ? '官方僅公布日期' : '官方公布時間')]
          .map(function (value) { return esc(value); }).join('<em>·</em>') + '</p></div>'
      : '';

    var exhibitionDetails = e.tier === '全球重要展覽'
      ? '<div class="block"><div class="block-label">展覽資訊</div><p class="works-line">' +
        [e.exhibitionType || '國際展覽', e.edition || '屆次未標記',
          (e.startDate && e.endDate ? displayDate(e.startDate) + '—' + displayDate(e.endDate) : '展期未標記'),
          '主辦 ' + (e.organizer || '未標記'), '策展 ' + (e.curator || '未標記'),
          '場地 ' + (e.venue || '未標記'), '入場 ' + (e.admission || '依官方公告')]
          .map(function (value) { return esc(value); }).join('<em>·</em>') + '</p></div>'
      : '';

    var landmarkDetails = e.tier === '全球指標藝術節展'
      ? '<div class="block landmark-detail"><div class="block-label">節展定位</div><p class="works-line">' +
        [e.exhibitionType || '國際藝術節展', '創辦 ' + (e.founded || '未標記'),
          '頻率 ' + (e.frequency || '依官方公告'), '主辦 ' + (e.organizer || '未標記'),
          '場地 ' + (e.venue || '未標記')]
          .map(function (value) { return esc(value); }).join('<em>·</em>') + '</p>' +
        (e.focusAreas.length ? '<span class="tags landmark-focus">' + e.focusAreas.map(function (area) { return '<span class="tag">' + esc(area) + '</span>'; }).join('') + '</span>' : '') +
        (e.importance ? '<p class="landmark-importance">' + esc(e.importance) + '</p>' : '') + '</div>'
      : '';

    var artistStatement = e.artistStatement
      ? '<div class="block statement-block"><div class="block-label">創作者創作論述</div>' +
        '<p class="artist-statement">' + esc(e.artistStatement) + '</p>' +
        (e.artistStatementSource
          ? '<a class="statement-source" href="' + esc(e.artistStatementSource) + '" target="_blank" rel="noopener">第一方論述來源</a>'
          : '') +
        '</div>'
      : '';

    var curatorStatement = e.curatorStatement
      ? '<div class="block statement-block"><div class="block-label">策展論述</div>' +
        '<p class="artist-statement">' + esc(e.curatorStatement) + '</p>' +
        (e.curatorStatementSource
          ? '<a class="statement-source" href="' + esc(e.curatorStatementSource) + '" target="_blank" rel="noopener">官方策展論述</a>'
          : '') +
        '</div>'
      : '';

    var seen = {};
    var links = '';
    [[e.website, e.sourceName ? e.sourceName + ' 展覽資料' : '官方網站'], [e.workPage, '作品頁面'], [e.photo, '影像/介紹']].forEach(function (pair) {
      var u = pair[0];
      if (u && !seen[u]) {
        seen[u] = 1;
        links += '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + pair[1] + '</a>';
      }
    });
    if (MAP_WORKS[e.id]) links += '<a href="map/?work=' + encodeURIComponent(e.id) + '">' + (MAP_WORKS[e.id].locations.length ? '在作品地圖查看' : '作品位置待核') + '</a>';
    if (links) links = '<div class="links">' + links + '</div>';
    var sourceHistory = e.sourceIssues.length ? '<div class="block"><div class="block-label">資料原刊出處</div>' +
      e.sourceIssues.map(function (issue) { return '<a class="statement-source" href="' + esc(issue.url) + '" target="_blank" rel="noopener">GalleriesNow · ' + esc(issue.date) + '</a>'; }).join(' ') + '</div>' : '';

    var related = DATA.filter(function (candidate) {
      if (candidate.id === e.id) return false;
      return isCrossDatabaseCityMatch(e, candidate);
    }).slice(0, 6);
    var relatedHtml = related.length
      ? '<div class="block related-block"><div class="block-label">相關城市・跨資料庫</div><div class="related-list">' +
        related.map(function (item) { return '<button data-related-id="' + esc(item.id) + '"><b>' + esc(item.displayName) + '</b><span>' + esc(item.tier) + ' · ' + esc(item.cityKeywords.join(' / ')) + '</span></button>'; }).join('') +
        '</div></div>'
      : '';
    var cityHtml = e.cityKeywords.length
      ? '<div class="block"><div class="block-label">城市關鍵字</div><span class="tags">' + e.cityKeywords.map(function (city) { return '<span class="tag">#' + esc(city) + '</span>'; }).join('') + '</span></div>'
      : '';

    var caseStudy = e.caseFacts.length || e.caseSections.length || e.researchSources.length
      ? '<div class="case-study">'+(e.caseFacts.length?'<div class="block"><div class="block-label">作品檔案</div><table class="case-facts"><tbody>'+e.caseFacts.map(function(row){return '<tr><th scope="row">'+esc(row[0])+'</th><td>'+esc(row[1])+'</td></tr>';}).join('')+'</tbody></table></div>':'')+
        e.caseSections.map(function(section){return '<section class="block case-section"><h3>'+esc(section.title)+'</h3>'+section.paragraphs.map(function(p){return '<p>'+esc(p)+'</p>';}).join('')+'</section>';}).join('')+
        (e.researchSources.length?'<div class="block"><div class="block-label">研究來源</div><ol class="case-source-list">'+e.researchSources.map(function(source){return '<li><a href="'+esc(source.url)+'" target="_blank" rel="noopener">'+esc(source.label)+'</a></li>';}).join('')+'</ol></div>':'')+
        (e.notionUrl?'<div class="block"><a class="statement-source" href="'+esc(e.notionUrl)+'" target="_blank" rel="noopener">Notion 完整研究與原生圖像</a></div>':'')+'</div>' : '';
    var researchDetails = '<div class="block"><div class="block-label">研究分類</div><p>' + esc(researchSummary(e)) + '</p><small>依現有作品文字整理；未載明者保留待補。</small>' + ((e.facets.missing||[]).length ? '<div class="pending-detail"><strong>待補資料</strong><ul>'+pendingSummary(e)+'</ul></div>' : e.facets.scope==='profile' ? '<p class="research-note">這筆是藝術家或機構等介紹，場址、取得方式與單一作品年代不適用。</p>' : '') + '</div>';
    $('#panel').innerHTML =
      '<div class="panel-head"><div class="badges">' + badges + '</div>' +
      '<button class="close" id="sheetClose" aria-label="關閉">×</button></div>' +
      '<h2>' + esc(e.displayName) + '</h2>' +
      (e.subName ? '<p class="sub">' + esc(e.subName) + '</p>' : '') +
      '<p class="loc">' + esc(e.country) + '・' + esc(e.region) + '・' + esc(e.category) + '</p>' +
      fig + galleryHtml +
      '<p class="lead">' + esc(e.comment) + '</p>' +
      (e.classicDesc ? '<p class="desc">' + esc(e.classicDesc) + '</p>' : '') +
      caseStudy + researchDetails + accessDetails + sourceDifferences + contractTerms + imageDetails + sourceHistory + curatorStatement + artistStatement + works + landmarkDetails + exhibitionDetails + competitionDetails + mediaTags + cityHtml + relatedHtml + links +
      '<div class="panel-meta">更新 ' + displayDate(e.updated) + '・' + esc(e.id) + '</div>';

    lastFocus = document.activeElement;
    var sheet = $('#sheet');
    sheet.classList.add('open');
    requestAnimationFrame(function () { sheet.classList.add('show'); });
    document.documentElement.classList.add('lock');
    $('#sheetClose').addEventListener('click', closeSheet);
    $('#sheetClose').focus();
  }

  function closeSheet() {
    var sheet = $('#sheet');
    sheet.classList.remove('show');
    document.documentElement.classList.remove('lock');
    setTimeout(function () { sheet.classList.remove('open'); }, 360);
    if (lastFocus) lastFocus.focus();
  }

  function bind() {
    var t;
    $('#q').addEventListener('input', function () {
      clearTimeout(t);
      var v = this.value;
      t = setTimeout(function () { state.q = v; apply(); }, 70);
    });

    $('#segTier').addEventListener('click', function (ev) {
      var b = ev.target.closest('button');
      if (!b) return;
      state.tier = b.dataset.tier;
      this.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
      apply();

    });

    $('#sort').addEventListener('change', function () { state.sort = this.value; apply(); });
    $('#clearBtn').addEventListener('click', resetFilters);

    $('#grid').addEventListener('click', function (ev) {
      var c = ev.target.closest('.card');
      if (c) openSheet(c.dataset.id);
    });

    $('#latestRail').addEventListener('click', function (ev) {
      var c = ev.target.closest('.tk-item');
      if (c) openSheet(c.dataset.id);
    });

    $('#backdrop').addEventListener('click', closeSheet);
    $('#panel').addEventListener('click', function (ev) {
      var relatedButton = ev.target.closest('[data-related-id]');
      if (relatedButton) openSheet(relatedButton.dataset.relatedId);
    });

    document.querySelectorAll('[data-open-tier]').forEach(function (link) {
      link.addEventListener('click', function () {
        var tier = this.dataset.openTier;
        state.tier = tier;
        document.querySelectorAll('#segTier button').forEach(function (button) { button.classList.toggle('on', button.dataset.tier === tier); });
        apply();
      });
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && $('#sheet').classList.contains('open')) closeSheet();
      if (ev.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) {
        ev.preventDefault();
        $('#q').focus();
      }
    });

    $('#brandTop').addEventListener('click', function (ev) {
      ev.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    var topbar = $('#topbar');
    var toTop = $('#toTop');
    window.addEventListener('scroll', function () {
      topbar.classList.toggle('scrolled', window.scrollY > 24);
      if (toTop) toTop.classList.toggle('show', window.scrollY > 620);
    }, { passive: true });
    if (toTop) {
      toTop.addEventListener('click', function () {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    tickClocks();
    setInterval(tickClocks, 30000);
  }

  function clockText(tz) {
    try {
      return new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz
      }).format(new Date());
    } catch (err) {
      return '--:--';
    }
  }

  function tickClocks() {
    [['#ckTpe', 'Asia/Taipei'], ['#ckNbg', 'Europe/Berlin'], ['#ckUtc', 'UTC']].forEach(function (pair) {
      var el = $(pair[0]);
      if (el) el.textContent = clockText(pair[1]);
    });
  }

  function loadExhibitions() {
    return fetch('data/exhibition-manifest.json?t=' + Date.now()).then(function (r) {
      if (!r.ok) throw new Error('展覽清單 ' + r.status);
      return r.json();
    }).then(function (manifest) {
      var files = Array.isArray(manifest.files) && manifest.files.length ? manifest.files : ['exhibitions.json'];
      return Promise.all(files.map(function (file) {
        return fetch('data/' + file + '?t=' + encodeURIComponent(manifest.version || Date.now())).then(function (r) {
          if (!r.ok) throw new Error('展覽資料 ' + file + ' ' + r.status);
          return r.json();
        });
      })).then(function (payloads) {
        var ids = {};
        return { meta: manifest, entries: payloads.reduce(function (all, payload) {
          return all.concat(payload.entries || []);
        }, []).filter(function (entry) {
          if (ids[entry.id]) return false;
          ids[entry.id] = true;
          return true;
        }) };
      });
    });
  }

  Promise.all([
    fetch('data/artists.json?t=' + Date.now()).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }),
    loadExhibitions(),
    fetch('data/competitions.json?t=' + Date.now()).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }),
    fetch('data/competition-manifest.json?t=' + Date.now()).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }),
    fetch('data/exhibition-manifest.json?t=' + Date.now()).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }),
    fetch('data/landmark-events.json?t=' + Date.now()).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }),
    fetch('data/landmark-event-manifest.json?t=' + Date.now()).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }),
    fetch('data/artwork-map.json?t=' + Date.now()).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(function () { return { works: [] }; })
  ])
    .then(function (payloads) {
      (payloads[7].works || []).forEach(function (work) { MAP_WORKS[work.id] = work; });
      var json = payloads[0];
      var exhibitions = payloads[1];
      var competitions = payloads[2];
      META = json.meta || {};
      META.competitionManifestVersion = payloads[3].version || '';
      META.competitionManifestGeneratedAt = payloads[3].generatedAt || '';
      META.exhibitionManifestVersion = payloads[4].version || '';
      META.exhibitionManifestGeneratedAt = payloads[4].generatedAt || '';
      META.landmarkEventManifestVersion = payloads[6].version || '';
      META.landmarkEventManifestGeneratedAt = payloads[6].generatedAt || '';
      META.exhibitionTotal = (exhibitions.entries || []).length;
      META.landmarkEventTotal = (payloads[5].entries || []).length;
      var rawEntries = (Array.isArray(json) ? json : (json.entries || []))
        .concat(exhibitions.entries || [])
        .concat(payloads[5].entries || [])
        .concat((competitions.entries || []).filter(function (entry) { return !isExpired(entry); }));
      DATA = rawEntries.map(normalizeEntry).filter(function (e) { return e.name && e.name !== '未命名條目'; });
      DATA.forEach(function (entry) {
        entry.relatedByCity = DATA.filter(function (candidate) {
          if (candidate.id === entry.id) return false;
          return isCrossDatabaseCityMatch(entry, candidate);
        }).map(function (candidate) { return candidate.id; });
      });
      renderStats();
      buildChips();
      readResearchUrl();
      bindResearch();
      bind();
      apply();
      var targetWork = new URLSearchParams(window.location.search).get('work');
      if (targetWork && DATA.some(function (entry) { return entry.id === targetWork; })) openSheet(targetWork);
    })
    .catch(function (err) {
      $('#grid').innerHTML = '<div class="empty"><i class="dot"></i><p>資料載入失敗，請重新整理頁面。</p><small>' + esc(err.message) + '</small></div>';
      $('#resultCount').textContent = '載入失敗';
      $('#dailyLead').textContent = '資料載入失敗。';
    });
})();

