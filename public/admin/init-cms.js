// Decap CMS 动态初始化：按顶部语言下拉派生【全部 14 个集合】
// ------------------------------------------------------------
// 阶段一：语言切换彻底化
//   i18n:true 集合（products/categories/cases/downloads/posts）：
//     folder 改为 src/content/{collection}/{lang}，只显示当前语言
//   i18n:false 集合（site/solutions/services/partners/support/about/contact）：
//     转为 file collection，只指向 {lang}-settings.md 或 {lang}-index.md
//
// 阶段二：侧边栏分组
//   集合按"内容管理""页面文案""Logo 墙与资质"三组用分隔线分开
//
// 效果：切换顶部语言并刷新后，整个后台所有集合只显示当前语言内容。
// 侧边栏按逻辑分组，不再是一堆平铺列表。
(function () {
  var LANGS = ['zh', 'en', 'de'];
  var lang = localStorage.getItem('cms-lang');
  if (LANGS.indexOf(lang) < 0) lang = 'zh';

  // 切换语言刷新后，若 Decap 的 GitHub OAuth token 从 localStorage 丢失，
  // 从 sessionStorage 备份恢复，避免每次切语言都重新登录
  (function restoreAuthBackup() {
    try {
      var user = localStorage.getItem('decap-cms-user');
      var backup = sessionStorage.getItem('cms-lang-user-backup');
      if (!user && backup) {
        localStorage.setItem('decap-cms-user', backup);
      }
      sessionStorage.removeItem('cms-lang-user-backup');
    } catch (e) { /* ignore */ }
  })();

  var VIEW_FILTERS = {
    zh: [
      { label: '全部', field: 'category', pattern: '.*' },
      { label: '仪器仪表采集（含二级）', field: 'category', pattern: 'daq-meter.*' },
      { label: '电表采集', field: 'category', pattern: 'daq-meter-electric' },
      { label: '其他类仪表采集', field: 'category', pattern: 'daq-meter-other' },
      { label: '无线传感器（含二级）', field: 'category', pattern: 'daq-sensor.*' },
      { label: '电力类传感器', field: 'category', pattern: 'daq-sensor-power' },
      { label: '环境类传感器', field: 'category', pattern: 'daq-sensor-env' },
      { label: '定时抓拍', field: 'category', pattern: 'daq-camera' },
      { label: '采集终端', field: 'category', pattern: 'daq-gateway' },
      { label: '软件平台', field: 'category', pattern: 'daq-software' },
      { label: '安装施工', field: 'category', pattern: 'daq-install' }
    ],
    en: [
      { label: 'All', field: 'category', pattern: '.*' },
      { label: 'Wireless Sensors (incl. sub)', field: 'category', pattern: '^(wirelesssensor|temperature-vibration-sensors|pressure-sensors|current-sensors|environmental-sensors|level-sensors|flow-sensors|water-quality-sensors|distance-position-sensors)$' },
      { label: 'Environmental Sensors', field: 'category', pattern: 'environmental-sensors' },
      { label: 'Temperature & Vibration Sensors', field: 'category', pattern: 'temperature-vibration-sensors' },
      { label: 'Pressure Sensors', field: 'category', pattern: 'pressure-sensors' },
      { label: 'Current Sensors', field: 'category', pattern: 'current-sensors' },
      { label: 'Level Sensors', field: 'category', pattern: 'level-sensors' },
      { label: 'Flow Sensors', field: 'category', pattern: 'flow-sensors' },
      { label: 'Water Quality Sensors', field: 'category', pattern: 'water-quality-sensors' },
      { label: 'Distance & Position Sensors', field: 'category', pattern: 'distance-position-sensors' },
      { label: 'Data Acquisition & IoT Gateways (incl. sub)', field: 'category', pattern: '^(plcacquisition|communication-devices|data-acquisition-terminals|iot-gateways)$' },
      { label: 'Energy Monitoring (incl. sub)', field: 'category', pattern: '^(instrumentation|energy-data-acquisition|power-monitoring-devices|smart-energy-meter|instrument-acquisition)$' },
      { label: 'IoT Software (incl. sub)', field: 'category', pattern: '^(dataacquisitionsoftware|custom-iot-solution|data-visualization-system|industrial-iot-platform)$' },
      { label: 'Vision & Recognition (incl. sub)', field: 'category', pattern: '^(wirelesstimingphotography|industrial-cameras|aivision-ocr|alarm-devices)$' }
    ],
    de: [
      { label: 'Alle', field: 'category', pattern: '.*' },
      { label: 'Instrumentierung (inkl. Unterkategorie)', field: 'category', pattern: '^(instrumentation|instrument-acquisition)$' },
      { label: 'Instrumentenerfassung', field: 'category', pattern: 'instrument-acquisition' },
      { label: 'Funksensoren', field: 'category', pattern: 'wirelesssensor' },
      { label: 'Drahtlose Intervallfotografie', field: 'category', pattern: 'wirelesstimingphotography' },
      { label: 'PLC-Erfassung', field: 'category', pattern: 'plcacquisition' },
      { label: 'Datenerfassungssoftware', field: 'category', pattern: 'dataacquisitionsoftware' }
    ]
  };

  // ─────────────────────────────────────────────────────────────
  // ③ 项目案例 / ⑥ 方案库：后台列表的「筛选」下拉
  //   跟「① 产品」一致，直接用 Decap 原生 view_filters（按 frontmatter 字段过滤，不依赖 DOM）。
  //   注意：Decap 内核对多个已选筛选项用 every（交集），同一字段多选会互相抵消，
  //   所以每个集合只提供一组同字段的分类筛选项，当作单选用。
  // ─────────────────────────────────────────────────────────────
  function escapeRe(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  function exactPattern(values) {
    return '^(?:' + values.filter(Boolean).map(escapeRe).join('|') + ')$';
  }

  // 「项目案例」的所属行业：三种语言共用同一组中文值（industry 是 i18n:duplicate）
  var CASE_INDUSTRIES = ['智能制造', '光伏新能源', '智慧城市', '电力与能源', '智慧矿山', '其他'];
  var CASE_FILTERS = [{ label: '全部行业', field: 'industry', pattern: '.*' }].concat(
    CASE_INDUSTRIES.map(function (v) {
      return {
        label: v === '其他' ? '其他（暂未归类）' : v,
        field: 'industry',
        pattern: exactPattern([v])
      };
    })
  );

  // plan-cats.json 取不到时的兜底候选（value = 下拉显示名，raws = md 里可能出现的原始写法）
  var PLAN_CAT_FALLBACK = {
    zh: [
      { value: '智能制造', raws: ['智能制造'] },
      { value: '电力与能源', raws: ['电力与能源'] },
      { value: '机器视觉与仪表识别', raws: ['机器视觉与仪表识别'] },
      { value: '其他', raws: ['其他'] }
    ],
    en: [
      { value: 'Smart Manufacturing', raws: ['Smart Manufacturing', '智能制造'] },
      { value: 'Power & Energy', raws: ['Power & Energy', '电力与能源'] },
      { value: 'Machine Vision & Meter Reading', raws: ['Machine Vision & Meter Reading', '机器视觉与仪表识别'] },
      { value: 'Others', raws: ['Others', '其他'] }
    ],
    de: [
      { value: '智能制造', raws: ['智能制造'] },
      { value: '电力与能源', raws: ['电力与能源'] },
      { value: '机器视觉与仪表识别', raws: ['机器视觉与仪表识别'] },
      { value: '其他', raws: ['其他'] }
    ]
  };

  // 方案库筛选项：优先用站上真实分类（含英文库自行新增的分类），取不到再用兜底列表
  function buildPlanFilters(catalog, l) {
    var cats =
      catalog && Array.isArray(catalog.categories) && catalog.categories.length
        ? catalog.categories
        : PLAN_CAT_FALLBACK[l] || PLAN_CAT_FALLBACK.zh;
    var out = [{ label: '全部分类', field: 'category', pattern: '.*' }];
    cats.forEach(function (c) {
      var raws = c.raws && c.raws.length ? c.raws.slice() : [c.value];
      // 本地化显示名本身也可能就是原始写法，补进去避免漏匹配
      if (raws.indexOf(c.value) < 0) raws.push(c.value);
      var parts = raws.filter(Boolean).map(escapeRe);
      // 「其他 / Others」额外覆盖「分类留空」的方案（站上会把留空的归到 other）
      var pat = c.key === 'other' ? '^(?:' + parts.join('|') + '|)$' : '^(?:' + parts.join('|') + ')$';
      out.push({ label: c.value, field: 'category', pattern: pat });
    });
    return out;
  }

  // 拉取构建期产物 /<lang>/plan-cats.json，带 2.5s 超时兜底，绝不阻塞 CMS 初始化
  function loadPlanCatalog(l) {
    return new Promise(function (resolve) {
      var settled = false;
      function done(v) {
        if (!settled) {
          settled = true;
          resolve(v);
        }
      }
      var timer = setTimeout(function () { done(null); }, 2500);
      try {
        var url = new URL('../' + l + '/plan-cats.json', location.href).href;
        fetch(url, { cache: 'no-store' })
          .then(function (r) { return r && r.ok ? r.json() : null; })
          .then(function (d) {
            clearTimeout(timer);
            done(d && Array.isArray(d.categories) && d.categories.length ? d : null);
          })
          .catch(function () { clearTimeout(timer); done(null); });
      } catch (e) {
        clearTimeout(timer);
        done(null);
      }
    });
  }

  // 分类名称映射（slug -> 显示名称），用于产品列表分组标题替换
  var CATEGORY_MAP = {
    zh: {
      'daq-meter': '仪器仪表采集',
      'daq-meter-electric': '仪器仪表采集 / 电表采集',
      'daq-meter-other': '仪器仪表采集 / 其他类仪表采集',
      'daq-sensor': '无线传感器',
      'daq-sensor-env': '无线传感器 / 环境类传感器',
      'daq-sensor-power': '无线传感器 / 电力类传感器',
      'daq-camera': '定时抓拍',
      'daq-gateway': '采集终端',
      'daq-software': '软件平台',
      'daq-install': '安装施工'
    },
    en: {
      'wirelesssensor': 'Wireless Sensors',
      'temperature-vibration-sensors': 'Wireless Sensors / Temperature & Vibration Sensors',
      'pressure-sensors': 'Wireless Sensors / Pressure Sensors',
      'current-sensors': 'Wireless Sensors / Current Sensors',
      'environmental-sensors': 'Wireless Sensors / Environmental Sensors',
      'level-sensors': 'Wireless Sensors / Level Sensors',
      'flow-sensors': 'Wireless Sensors / Flow Sensors',
      'water-quality-sensors': 'Wireless Sensors / Water Quality Sensors',
      'distance-position-sensors': 'Wireless Sensors / Distance & Position Sensors',
      'plcacquisition': 'Data Acquisition & IoT Gateways',
      'communication-devices': 'Data Acquisition & IoT Gateways / Communication Devices',
      'data-acquisition-terminals': 'Data Acquisition & IoT Gateways / Data Acquisition Terminals',
      'iot-gateways': 'Data Acquisition & IoT Gateways / IoT Gateways',
      'instrumentation': 'Energy Monitoring',
      'energy-data-acquisition': 'Energy Monitoring / Energy Data Acquisition',
      'power-monitoring-devices': 'Energy Monitoring / Power Monitoring Devices',
      'smart-energy-meter': 'Energy Monitoring / Smart Energy Meter',
      'instrument-acquisition': 'Energy Monitoring / Smart Energy Meter',
      'dataacquisitionsoftware': 'IoT Software',
      'custom-iot-solution': 'IoT Software / Custom IoT Solution',
      'data-visualization-system': 'IoT Software / Data Visualization System',
      'industrial-iot-platform': 'IoT Software / Industrial IoT Platform',
      'wirelesstimingphotography': 'Vision & Recognition',
      'industrial-cameras': 'Vision & Recognition / Industrial Cameras',
      'aivision-ocr': 'Vision & Recognition / AI Vision & OCR',
      'alarm-devices': 'Vision & Recognition / Alarm Devices'
    },
    de: {
      'instrumentation': 'Instrumentierung',
      'instrument-acquisition': 'Instrumentierung / Instrumentenerfassung',
      'wirelesssensor': 'Funksensoren',
      'wirelesstimingphotography': 'Drahtlose Intervallfotografie',
      'plcacquisition': 'PLC-Erfassung',
      'dataacquisitionsoftware': 'Datenerfassungssoftware'
    }
  };
  var CAT_NAMES = CATEGORY_MAP[lang] || {};
  var CAT_ORDER = Object.keys(CAT_NAMES);

  // 文案集合（i18n:false）的文件后缀映射
  // site -> zh-settings.md, solutions -> zh-index.md, etc.
  var FILE_SUFFIX = {
    site: 'settings',
    solutions: 'index',
    services: 'index',
    partners: 'index',
    join: 'index',
    honors: 'index',
    integrators: 'index',
    customers: 'index',
    support: 'index',
    about: 'index',
    contact: 'index'
  };

  // 集合 label 映射
  var LABEL_MAP = {
    products: '产品',
    categories: '产品分类',
    cases: '项目案例',
    downloads: '下载中心',
    posts: '博客文章',
    site: '网站基础文案',
    solutions: '解决方案',
    services: '服务与支持',
    partners: '合作伙伴',
    join: '加入我们',
    honors: '荣誉资质（认证证书）',
    integrators: '系统集成商（Logo 墙）',
    customers: '行业客户（Logo 墙）',
    support: '技术支持',
    about: '关于我们',
    contact: '联系我们'
  };

  // 内容管理组（用于侧边栏分组判断）
  var I18N_COLLECTIONS = ['products', 'categories', 'cases', 'downloads', 'posts'];
  // i18n:false 集合列表（file 派生）
  // 注意：support（技术支持）已并入「服务与支持」页面文案，不再单独出现在后台
  var SINGLE_FILE_COLLECTIONS = ['site', 'solutions', 'services', 'partners', 'join', 'about', 'contact', 'honors', 'integrators', 'customers'];
  // 侧栏第三组：Logo 墙与资质证书（同样走 i18n:false 单文件派生，只是侧栏单独分组、排在最后）
  var ASSET_COLLECTIONS = ['honors', 'integrators', 'customers'];

  // 复制模板集合并去掉 i18n 相关属性，锁定到指定语言的目录
  // 关键：把所有 media_folder 改为绝对路径（以 / 开头，相对仓库根）。
  // 否则 Decap 会按"相对 collection folder"解析，导致图片错位到
  // src/content/xxx/zh/public/images/...，选图弹窗空白、线上图片 404。
  function absolutizeMediaFolder(field) {
    if (!field) return;
    if (field.media_folder) {
      if (field.media_folder.charAt(0) !== '/') {
        field.media_folder = '/' + field.media_folder;
      }
    }
    // 递归处理 list/object 等嵌套 widget 的 fields
    if (Array.isArray(field.fields)) {
      field.fields.forEach(absolutizeMediaFolder);
    }
  }

  function derive(collection, folder, label) {
    var c = JSON.parse(JSON.stringify(collection));
    delete c.i18n;
    delete c.hide;
    c.folder = folder;
    c.label = label;
    // 集合级 media_folder：没设置则用全局默认（绝对路径）；有则转绝对路径
    if (!c.media_folder) {
      c.media_folder = '/public/images';
      c.public_folder = c.public_folder || '/images';
    } else if (c.media_folder.charAt(0) !== '/') {
      c.media_folder = '/' + c.media_folder;
    }
    // 递归处理所有嵌套字段的 media_folder（如 docs 字段下 list 里的 file widget）
    (c.fields || []).forEach(function (f) {
      delete f.i18n;
      absolutizeMediaFolder(f);
    });
    return c;
  }

  // 将 folder 集合转为 file 集合，只指向当前语言的那一个文件
  // 用于 i18n:false 的文案集合，让后台只显示当前语言的文件
  function deriveSingleFile(collection, lang, label, fileSuffix) {
    var c = JSON.parse(JSON.stringify(collection));
    delete c.i18n;
    delete c.hide;
    // file 集合也需要绝对路径 media_folder，避免再次错位
    if (!c.media_folder) {
      c.media_folder = '/public/images';
      c.public_folder = c.public_folder || '/images';
    } else if (c.media_folder.charAt(0) !== '/') {
      c.media_folder = '/' + c.media_folder;
    }
    (c.fields || []).forEach(function (f) {
      delete f.i18n;
      absolutizeMediaFolder(f);
    });
    delete c.folder;
    delete c.identifier_field;
    delete c.create;
    c.label = label;
    var fileName = lang + '-' + fileSuffix + '.md';
    c.files = [{
      name: lang + '-' + fileSuffix,
      label: label,
      file: 'src/content/' + c.name + '/' + fileName,
      fields: c.fields
    }];
    (c.fields || []).forEach(function (f) {
      delete f.i18n;
      if (f.fields) f.fields.forEach(function (sf) { delete sf.i18n; });
    });
    return c;
  }

  // ============================================================
  // 分类列表树形折叠：点击父类（折叠箭头）展开/收起其二级分类
  // ============================================================
  function maybeTreeify() {
    if (location.hash.indexOf('collections/categories') < 0) return;
    var ul = document.querySelector('main ul');
    if (!ul) return;

    ul.classList.add('tree-root');

    var lis = Array.prototype.slice.call(ul.children).filter(function (c) {
      return c.tagName === 'LI' && c.querySelector('h2');
    });
    if (lis.length < 2) return;

    Array.prototype.slice.call(ul.querySelectorAll('.tree-toggle')).forEach(function (t) { t.remove(); });
    lis.forEach(function (li) {
      li.classList.remove('tree-parent', 'tree-child');
      li.style.order = '';
    });

    var parents = {}, childrenMap = {};
    lis.forEach(function (li) {
      var h = li.querySelector('h2');
      var t = h ? h.textContent.trim() : '';
      var i = t.indexOf(' / ');
      if (i >= 0) {
        var p = t.slice(0, i);
        (childrenMap[p] = childrenMap[p] || []).push(li);
      } else {
        parents[t] = li;
      }
    });

    var order = 100;
    Object.keys(parents).forEach(function (p) {
      var pli = parents[p];
      pli.style.order = order;
      pli.classList.add('tree-parent');

      var children = childrenMap[p] || [];
      children.forEach(function (cli, idx) {
        cli.style.order = order + idx + 1;
        cli.classList.add('tree-child');
      });

      if (children.length > 0) {
        var tog = document.createElement('button');
        tog.type = 'button';
        tog.className = 'tree-toggle';
        tog.textContent = '▾';
        tog.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          var open = children[0].style.display !== 'none';
          children.forEach(function (cli) { cli.style.display = open ? 'none' : ''; });
          tog.textContent = open ? '▸' : '▾';
        });
        pli.insertBefore(tog, pli.firstChild);
      }

      order += 100;
    });
  }

  // ============================================================
  // 产品列表分组增强
  // ============================================================
  function maybeProductGroups() {
    if (location.hash.indexOf('collections/products') < 0) return;
    var map = CAT_NAMES;
    if (!map || !Object.keys(map).length) return;

    var root = document.querySelector('#nc-root');
    if (!root) return;

      var slugs = Object.keys(map);
      var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
      var node;
      var replacedParents = [];
      var replacedCount = 0;
      while ((node = walker.nextNode())) {
        var text = node.nodeValue;
        if (!text) continue;
        var trimmed = text.trim();
        if (!trimmed) continue;
        var parent = node.parentElement;
        if (!parent) continue;
        var closestH2 = parent.closest ? parent.closest('h2') : null;
        if (closestH2 && (!closestH2.className || closestH2.className.indexOf('GroupHeading') < 0)) continue;
        var match = trimmed.match(/([a-z0-9-]+)(\s*\(\d+\))?$/);
        if (!match) continue;
        var slug = match[1];
        if (slugs.indexOf(slug) < 0) continue;
        var count = match[2] || '';
        node.nodeValue = map[slug] + count;
        replacedCount++;

        var header = parent.closest ? parent.closest('li, div, section') : parent;
        if (header && replacedParents.indexOf(header) < 0) {
          replacedParents.push(header);
          header.classList.add('product-group-header');
          if (!header.querySelector('.product-group-arrow')) {
            var arrow = document.createElement('span');
            arrow.className = 'product-group-arrow';
            arrow.textContent = '▾';
            header.insertBefore(arrow, header.firstChild);
          }
          if (!header.dataset.groupBound) {
            header.dataset.groupBound = '1';
            (function (h) {
              h.addEventListener('click', function (e) {
                var t = e.target;
                if (t && (t.tagName === 'A' || t.tagName === 'BUTTON' || t.closest('a, button'))) return;
                toggleProductGroup(h);
              });
            })(header);
          }
        }
      }
      return replacedCount;
    }

    var _pgAttempts = 0;
    function pollProductGroups() {
      if (++_pgAttempts > 50) return;
      if (location.hash.indexOf('collections/products') < 0) return;
      var count = maybeProductGroups();
      console.log('[product-groups] poll #' + _pgAttempts + ' replaced=' + count);
      setTimeout(pollProductGroups, 700);
    }

  function toggleProductGroup(header) {
    var arrow = header.querySelector('.product-group-arrow');
    var items = [];
    var sibling = header.nextElementSibling;
    while (sibling) {
      if (sibling.classList && sibling.classList.contains('product-group-header')) break;
      items.push(sibling);
      sibling = sibling.nextElementSibling;
    }
    if (!items.length) {
      var list = header.parentElement && header.parentElement.querySelector('ul, ol');
      if (list && list !== header) {
        items = Array.prototype.slice.call(list.children);
      }
    }
    if (!items.length) return;

    var open = items[0].style.display !== 'none';
    items.forEach(function (it) { it.style.display = open ? 'none' : ''; });
    if (arrow) arrow.textContent = open ? '▸' : '▾';
    header.classList.toggle('collapsed', open);
  }

  // ============================================================
  // 侧边栏分组：在"内容管理"和"页面文案"两组之间插入分隔标题
  // ============================================================
  function injectSidebarGroups() {
    var root = document.querySelector('#nc-root') || document.body;
    // 查找侧边栏中指向 collections 的链接
    var links = root.querySelectorAll('a[href*="#/collections/"]');
    if (links.length < 4) return;

    // 检查是否已注入
    var existing = root.querySelector('.cms-group-sep');
    if (existing) return;

    // 侧栏分组配置（顺序 = 侧栏出现顺序）：
    //   ① 内容管理（i18n 集合）② 页面文案（单文件页面）③ Logo 墙与资质（同样单文件，但单独分组）
    var GROUPS = [
      { label: '内容管理', names: I18N_COLLECTIONS.concat(['plans', 'resources']), cls: 'cms-group-content' },
      { label: '页面文案', names: SINGLE_FILE_COLLECTIONS, cls: 'cms-group-page' },
      { label: 'Logo 墙与资质', names: ASSET_COLLECTIONS, cls: 'cms-group-assets' }
    ];

    var sepInserted = {};

    links.forEach(function (link) {
      var href = link.getAttribute('href') || '';

      for (var g = 0; g < GROUPS.length; g++) {
        var group = GROUPS[g];
        if (sepInserted[g]) continue;

        var hit = false;
        for (var i = 0; i < group.names.length; i++) {
          if (href.indexOf('collections/' + group.names[i]) >= 0) { hit = true; break; }
        }
        if (!hit) continue;

        sepInserted[g] = true;
        var prev = link.previousElementSibling;
        if (!prev || !prev.classList || !prev.classList.contains('cms-group-sep')) {
          var sep = document.createElement('div');
          sep.className = 'cms-group-sep ' + group.cls;
          sep.textContent = group.label;
          link.parentNode.insertBefore(sep, link);
        }
        break;
      }
    });
  }

  // 注入样式：树形 + 产品分组 + 侧边栏分组
  (function () {
    var st = document.createElement('style');
    st.textContent =
      '.tree-root{display:flex !important;flex-direction:column !important;}' +
      '.tree-parent{position:relative;padding-left:4px !important;}' +
      '.tree-parent h2{padding-left:34px !important;margin-left:0 !important;}' +
      '.tree-toggle{position:absolute;left:10px;top:50%;transform:translateY(-50%);width:18px;height:18px;line-height:15px;text-align:center;border:1px solid #cbd5e1;background:#f1f5f9;cursor:pointer;border-radius:3px;z-index:3;font-size:12px;padding:0;}' +
      '.tree-toggle:hover{background:#e2e8f0;}' +
      '.tree-child{margin-left:40px !important;padding-left:14px !important;border-left:2px solid #cbd5e1;background:#f8fafc;}' +
      '.tree-child h2{font-weight:400;}' +
      '.product-group-header{cursor:pointer;user-select:none;}' +
      '.product-group-header .product-group-arrow{display:inline-block;width:18px;height:18px;line-height:15px;text-align:center;border:1px solid #cbd5e1;background:#f1f5f9;border-radius:3px;font-size:12px;margin-right:6px;}' +
      // 侧边栏分组分隔
      '.cms-group-sep{font-size:11px !important;font-weight:700 !important;color:#64748b !important;text-transform:uppercase !important;letter-spacing:0.08em !important;padding:12px 16px 4px !important;margin-top:8px !important;border-top:1px solid #e2e8f0 !important;background:#f8fafc !important;pointer-events:none;}' +
      '.cms-group-sep:first-child{border-top:none !important;margin-top:0 !important;}' +
      // 媒体库排序按钮
      '#cms-media-sort-btn{position:fixed;top:80px;right:24px;z-index:99999;padding:9px 16px;background:#1f2937;color:#fff;border:none;border-radius:6px;cursor:pointer;font-size:13px;box-shadow:0 2px 8px rgba(0,0,0,0.25);font-family:system-ui,-apple-system,sans-serif;font-weight:500;}' +
      '#cms-media-sort-btn:hover{background:#374151 !important;}' +
      '#cms-media-sort-btn:active{transform:translateY(1px);}';
    document.head.appendChild(st);
  })();

  // ============================================================
  // 媒体库排序按钮：浮动按钮，点击切换"按上传时间"升序/降序
  // 基于文件名中的数字串近似（13位毫秒时间戳或微信图片日期时间 20260930105101）
  // ============================================================
  var _mediaSort = { order: 'desc' };

  // 从文件名解析上传时间戳（毫秒）。无法识别返回 null。
  function parseFileTimestamp(name) {
    if (!name) return null;
    // 1) 13 位以上毫秒时间戳：如 1747040924193550.png（取前 13 位）
    var m = name.match(/(\d{13,})/);
    if (m) {
      var ts = parseInt(m[1].substring(0, 13), 10);
      if (ts > 1000000000000) return ts; // 2001 年之后
    }
    // 2) 微信图片 14 位日期时间：20260930105101 → 2026-09-30 10:51:01
    m = name.match(/(\d{14})/);
    if (m) {
      var s = m[1];
      var y = parseInt(s.substring(0, 4), 10);
      var mo = parseInt(s.substring(4, 6), 10);
      var d = parseInt(s.substring(6, 8), 10);
      var h = parseInt(s.substring(8, 10), 10);
      var mi = parseInt(s.substring(10, 12), 10);
      var se = parseInt(s.substring(12, 14), 10);
      if (y >= 2000 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && h < 24 && mi < 60 && se < 60) {
        return new Date(y, mo - 1, d, h, mi, se).getTime();
      }
    }
    // 3) 8 位日期：20260930
    m = name.match(/(\d{8})/);
    if (m) {
      var s2 = m[1];
      var y2 = parseInt(s2.substring(0, 4), 10);
      var mo2 = parseInt(s2.substring(4, 6), 10);
      var d2 = parseInt(s2.substring(6, 8), 10);
      if (y2 >= 2000 && y2 <= 2100 && mo2 >= 1 && mo2 <= 12 && d2 >= 1 && d2 <= 31) {
        return new Date(y2, mo2 - 1, d2).getTime();
      }
    }
    return null;
  }

  // 找媒体库弹窗里的图片网格容器与图片列表
  // 通用检测：任何 img，排除明显的 icon/avatar/logo/data URL/SVG
  function findMediaGallery() {
    var allImgs = Array.prototype.slice.call(document.querySelectorAll('img'));
    var imgs = allImgs.filter(function (img) {
      var src = img.getAttribute('src') || '';
      if (!src) return false;
      if (src.indexOf('data:') === 0) return false;
      if (/\.svg($|\?)/i.test(src)) return false;
      // 排除小尺寸 icon（已加载完成的）
      var nw = img.naturalWidth || 0;
      var nh = img.naturalHeight || 0;
      if (nw > 0 && nw < 48) return false;
      if (nh > 0 && nh < 48) return false;
      // 排除 class 含 avatar/logo/icon 的
      var cls = img.className || '';
      if (typeof cls === 'string' && /avatar|logo|icon/i.test(cls)) return false;
      var pEl = img.parentElement;
      var pCls = pEl ? (pEl.className || '') : '';
      if (typeof pCls === 'string' && /avatar|logo|icon/i.test(pCls)) return false;
      return true;
    });
    if (imgs.length < 2) return null;
    // 找第一张图片的卡片层（向上找直到父容器有多个子元素）
    var firstImg = imgs[0];
    var item = firstImg;
    for (var i = 0; i < 6; i++) {
      var p = item.parentElement;
      if (!p) break;
      if (p.children.length > 1) break;
      item = p;
    }
    var grid = item.parentElement;
    if (!grid) return null;
    return { grid: grid, imgs: imgs };
  }

  function ensureMediaSortButton() {
    var container = findMediaGallery();
    var has = !!container && container.imgs.length >= 2;
    var existing = document.getElementById('cms-media-sort-btn');
    if (has && !existing) {
      var btn = document.createElement('button');
      btn.id = 'cms-media-sort-btn';
      btn.type = 'button';
      btn.textContent = '⇅ 按上传时间排序（新→旧）';
      btn.addEventListener('click', function () {
        _mediaSort.order = _mediaSort.order === 'desc' ? 'asc' : 'desc';
        btn.textContent = _mediaSort.order === 'desc' ? '⇅ 按上传时间排序（新→旧）' : '⇅ 按上传时间排序（旧→新）';
        sortMediaGallery();
      });
      document.body.appendChild(btn);
    } else if (!has && existing) {
      existing.remove();
    }
  }

  function sortMediaGallery() {
    var container = findMediaGallery();
    if (!container) return;
    var grid = container.grid;
    var imgs = container.imgs;

    // 找每张图片对应的卡片元素（向上找直到父容器是 grid）
    var items = imgs.map(function (img) {
      var item = img;
      for (var i = 0; i < 6; i++) {
        var p = item.parentElement;
        if (!p) break;
        if (p === grid) break;
        item = p;
      }
      var src = img.getAttribute('src') || '';
      var name = decodeURIComponent(src.split('/').pop() || '');
      var ts = parseFileTimestamp(name);
      return { item: item, name: name, ts: ts };
    });

    // 验证所有 item 父元素一致（同一个 grid）
    var parent = items[0].item.parentElement;
    var allSame = items.every(function (it) { return it.item.parentElement === parent; });
    if (!allSame) {
      console.warn('[media-sort] 图片项父容器不一致，跳过排序');
      return;
    }

    items.sort(function (a, b) {
      if (a.ts !== null && b.ts !== null) {
        return _mediaSort.order === 'desc' ? b.ts - a.ts : a.ts - b.ts;
      }
      if (a.ts !== null) return -1;
      if (b.ts !== null) return 1;
      return _mediaSort.order === 'desc'
        ? b.name.localeCompare(a.name, 'zh')
        : a.name.localeCompare(b.name, 'zh');
    });

    // 重新插入（appendChild 会移动元素到末尾，按 items 顺序逐个插入）
    items.forEach(function (it) { parent.appendChild(it.item); });
    console.log('[media-sort] 排序完成：' + items.length + ' 张图片，顺序：' + _mediaSort.order);
  }

  // 监听 DOM 变化后重新执行增强逻辑。
  // ⚠️ 这里必须节流：媒体库渲染上百条媒体时会触发海量 mutation，
  // 若每次 mutation 都同步跑一遍DOM遍历/ Fiber操作，会把页面卡死（2026-10-23 实测）。
  // 做法：mutation 只负责「排一次队」，120ms 内的连续变化合并成一次执行。
  var _pending = false;
  function schedule() {
    if (_pending) return;
    _pending = true;
    setTimeout(function () {
      _pending = false;
      try { maybeTreeify(); } catch (e) { console.error('[treeify]', e); }
      try { maybeProductGroups(); } catch (e) { console.error('[product-groups]', e); }
      try { injectSidebarGroups(); } catch (e) { console.error('[sidebar-groups]', e); }
      try { ensureMediaSortButton(); } catch (e) { console.error('[media-sort]', e); }
    }, 120);
  }
  var _tw = new MutationObserver(schedule);
  _tw.observe(document.body, { childList: true, subtree: true });
  setTimeout(maybeTreeify, 400);
  setTimeout(maybeTreeify, 1200);
  setTimeout(injectSidebarGroups, 500);
  setTimeout(injectSidebarGroups, 1500);
  setTimeout(pollProductGroups, 600);
  setTimeout(ensureMediaSortButton, 500);
  setTimeout(ensureMediaSortButton, 1500);

  // ============================================================
  // 按语言派生全部 12 个集合后初始化 CMS
  // ============================================================
  Promise.all([
    fetch('config.yml?v=' + Date.now()).then(function (r) { return r.text(); }),
    loadPlanCatalog(lang)
  ])
    .then(function (res) {
      var text = res[0];
      var planCatalog = res[1];
      var config = jsyaml.load(text);
      config.backend = config.backend || {};
      config.backend.site_id = config.backend.site_id || 'daq-iot-website';

      // 按 name 索引所有模板集合
      var templates = {};
      (config.collections || []).forEach(function (c) {
        templates[c.name] = c;
      });

      var derived = [];

      // ── 内容管理组：i18n:true 集合，folder 派生到当前语言子目录 ──
      if (templates.products) {
        var products = derive(templates.products, 'src/content/products/' + lang, '① 产品');
        products.view_filters = VIEW_FILTERS[lang];
        products.view_groups = [{ label: '按分类分组', field: 'category' }];
        derived.push(products);
      }
      if (templates.categories) {
        var categories = derive(templates.categories, 'src/content/categories/' + lang, '② 产品分类');
        (categories.fields || []).forEach(function (f) {
          if (f.name === 'lang') f.default = lang;
        });
        derived.push(categories);
      }
      if (templates.cases) {
        var casesCol = derive(templates.cases, 'src/content/cases/' + lang, '③ 项目案例');
        // 列表顶部「筛选」下拉：按所属行业过滤（选项与案例编辑页的行业下拉一致）
        casesCol.view_filters = CASE_FILTERS;
        derived.push(casesCol);
      }
      if (templates.downloads) {
        derived.push(derive(templates.downloads, 'src/content/downloads/' + lang, '④ 下载中心'));
      }
      if (templates.posts) {
        derived.push(derive(templates.posts, 'src/content/posts/' + lang, '⑤ 博客文章'));
      }
      // ⑥ 方案库：只保留一个入口，跟随顶部语言下拉切换内容目录
      //   中文 / 德文 → src/content/plans（中文原稿，德文站仍回退中文正文）
      //   英文       → src/content/plans-en（英文译稿 + 英文独有方案）
      // 英文的封面与正文插图单独存 public/images/plans-en/<slug>/，与中文图完全分开。
      if (templates.plans) {
        var planIsEn = lang === 'en';
        var plan = derive(
          templates.plans,
          planIsEn ? 'src/content/plans-en' : 'src/content/plans',
          planIsEn ? '⑥ 方案库（English）' : '⑥ 方案库'
        );
        if (planIsEn) {
          plan.media_folder = '/public/images/plans-en/{{slug}}';
          plan.public_folder = '/images/plans-en/{{slug}}';
          plan.description =
            '英文站 /en/solutions 专用的方案库，和中文方案库完全分开：只显示这里的稿子，中文稿不会再出现在英文站。' +
            '内容存 src/content/plans-en，封面与正文图片存 public/images/plans-en/<方案名>/。' +
            '文件名叫什么，英文站的 URL 就是什么：分类/封面/排序留空时会沿用同名中文稿的值，' +
            '所以要继承中文信息就让文件名与中文一致（先在中文视图里看那篇的文件名，再切到 English 新建同名文件）。' +
            '中文没有的文件名也能直接发布，只在英文站出现。' +
            '分类直接填英文名，不跟中文分类联动，也不会自动翻译。';

          // 英文视图：只把「内容相关」的措辞调成英文，其余标签与提示保持中文，
          // 方便后台操作时按中文习惯阅读。
          var EN_PLAN_FIELDS = {
            title: {
              hint: '填英文标题（会同时生成文件名与 URL，建议短而具体，例如 wireless-vibration-monitoring）。' +
                '后期改标题会改变 URL。'
            },
            summary: {
              label: '一句话摘要（选填）',
              required: false,
              hint: '英文摘要，1-2 句即可，显示在列表卡片与详情页顶部；个别方案可以不填。'
            },
            category: {
              label: '一级分类（英文，自行维护）',
              // 英文分类完全自维护：不取中文分类的翻译，填什么英文名就显示什么。
              // 填新名字 → 左侧树自动多出一个一级节点；留空 → 沿用同名中文方案的分类（页面显示其英文名）。
              widget: 'string',
              hint: '点输入框右侧箭头，可从站上已有的一级分类里选；也可以直接输入新的英文分类名' +
                '（新增后会立刻生效，下次部署后自动出现在下拉里）。分类与中文完全独立、不会自动翻译。' +
                '留空 = 沿用同名中文方案的分类（页面自动显示对应的英文名）。'
            },
            subcategory: {
              label: '二级分类（英文，自行维护）',
              hint: '可从下拉里选已有二级分类（候选会跟随上面填的一级分类收窄），也可以直接输入新的英文名' +
                '（例如 Device Networking & Data Acquisition，注意 & 前后各留一个空格）。' +
                '留空 = 沿用同名中文方案的二级分类。'
            },
            body: {
              label: '正文（英文）',
              hint: '英文正文，支持标题、表格、图片；上传的图片自动存到 public/images/plans-en/<方案名>/。'
            },
            order: {
              hint: '同类内数字小的排前面；留空 = 沿用同名中文方案的排序。'
            },
            image: {
              hint: '列表卡片封面，建议 16:9。上传后自动存到 public/images/plans-en/<方案名>/，与中文图片分开。'
            },
            hidden: {
              label: '在英文站隐藏',
              hint: '只在英文站下架这一篇，中文站不受影响。'
            },
            sourceDoc: {
              hint: '选填，仅作追溯，页面上不显示。'
            }
          };
          (plan.fields || []).forEach(function (f) {
            var o = EN_PLAN_FIELDS[f.name];
            if (!o) return;
            if (o.label) f.label = o.label;
            if (o.hint) f.hint = o.hint;
            if (o.widget) f.widget = o.widget;
            // 改成自由填写后必须去掉原本的 select options，否则 Decap 校验会报错
            if (o.widget === 'string') delete f.options;
            if (f.name === 'order') delete f.default;
            if (f.name === 'summary') f.required = false;
          });
        }
        // 列表顶部「筛选」下拉：按一级分类过滤。
        // 候选项来自 /<lang>/plan-cats.json，英文库自行新增的分类在下次部署后会自动出现；
        // pattern 用 md 里的原始写法匹配，所以「英文稿沿用中文分类名」的条目也能筛到。
        plan.view_filters = buildPlanFilters(planCatalog, lang);
        derived.push(plan);
      }
      // ⑦ 资源库（文档/RMA/培训）：同样三语共用，不按语言派生
      if (templates.resources) {
        derived.push(derive(templates.resources, 'src/content/resources', '⑦ 资源库（文档/RMA/培训）'));
      }

      // ── 页面文案组：i18n:false 集合，转为 file collection 只指向当前语言文件 ──
      SINGLE_FILE_COLLECTIONS.forEach(function (name) {
        if (!templates[name]) return;
        var suffix = FILE_SUFFIX[name] || 'index';
        derived.push(deriveSingleFile(templates[name], lang, LABEL_MAP[name], suffix));
      });

      // 注：解决方案 / 服务与支持 / 合作伙伴 三个页面的「标签」= 页面自己的卡片列表
      // （在「页面文案 → 对应页面」的列表里维护）；案例通过 tags 关联到卡片标题，
      // 所以这里不需要单独的标签集合。

      config.collections = derived;

      // 本地预览：走 decap-server 本地 git-gateway（localhost:8081），无需真实 GitHub OAuth
      // 线上：走 GitHub OAuth，删除 local_backend 避免尝试连接不存在的本地服务器
      if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
        config.backend = { name: 'git-gateway', branch: 'main' };
        config.local_backend = { url: 'http://localhost:8081/api/v1' };
      } else {
        delete config.local_backend;
      }

      // load_config_file:false 必须放在 config 对象内部
      config.load_config_file = false;
      window.CMS.init({ config: config });
      console.log('[init-cms] 已按语言初始化后台：' + lang + '（' + derived.length + ' 个集合）');
    })
    .catch(function (e) {
      console.error('[init-cms] 初始化失败，回退默认初始化：', e);
      window.CMS.init();
    });
})();
