// Cloudflare Pages Function — OAuth 代理第 2 步(NetlifyAuthenticator 协议)
// GitHub 授权后回调本地址,用 code 换 access_token,再按 Decap 期望的字符串格式通知前台。
// 期望消息格式(字符串):
//   成功: "authorization:github:success:{\"token\":\"gho_xxx\"}"
//   失败: "authorization:github:error:{\"message\":\"...\"}"
//
// ── 多设备固定令牌模式（可选开关：Cloudflare Pages 环境变量 CMS_PAT）──
// 问题：同一个 GitHub 账号 + 同一个 OAuth App 在 GitHub 侧只维持一个有效用户令牌，
//       设备 B 重新授权换到新 token 后，设备 A 手里的旧 token 被作废，A 再发布就报
//       「保存内容失败: API_ERROR: Bad credentials」(GitHub REST 401)。
// 做法：配置 CMS_PAT 后，本页【仍要求用户走完 GitHub 授权页】(鉴权边界不降低)，
//       code 仍会向 GitHub 换一次 OAuth token 用于校验(验证 code 真实 + 授权人对
//       本仓库有 push 权限)，但换到的 token 立即丢弃、不下发；统一下发同一个固定 PAT。
//       于是所有设备、任意时候登录拿到的都是同一个令牌，不存在互相挤掉
//       (PAT 与 OAuth 用户令牌相互独立，不受后者轮换影响)。
//       Decap 只认 token 字段，paste-image.js / media-dedupe.js / md-path-guard.js
//       等后台增强脚本无需任何改动即可照常工作；PAT 最终仍存进各设备浏览器的
//       decap-cms-user，暴露面与原来的 OAuth token 相同。
// 未配置 CMS_PAT 时，完全走下面的原有 OAuth 换 token 流程，行为与改动前一致。
// PAT 建议用 GitHub fine-grained personal access token：只授权
// DAQIOT/daq-iot-website 一个仓库、权限 Contents: Read and write，
// 比原来 OAuth 申请的 scope=repo(全部仓库读写) 更小。
export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const provider = 'github';

  const fixedToken = String((env && env.CMS_PAT) || '').trim();
  if (fixedToken) {
    // 仍要求带 code：没有 code 说明不是从 GitHub 授权页回来的，拒绝下发令牌
    if (!code) {
      return errorResponse(provider, 'Missing authorization code from GitHub', 400);
    }

    // 用 code 向 GitHub 换一次 OAuth token：仅用于验证 code 真实有效、并确认
    // 授权人对本仓库有写权限；换到的 token 立即丢弃，不下发给浏览器。
    // 这一步不能省：否则任何人都能用自己的 GitHub 账号授权一次拿到合法 code，
    // 直接请求本回调地址，从返回的页面里读出固定 PAT。
    let oauthToken;
    try {
      const verifyResp = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          client_id: env.CLIENT_ID,
          client_secret: env.CLIENT_SECRET,
          code: code,
          redirect_uri: url.origin + '/oauth/callback',
        }),
      });
      const verifyText = await verifyResp.text();
      let verifyData;
      try {
        verifyData = JSON.parse(verifyText);
      } catch {
        const p = new URLSearchParams(verifyText);
        verifyData = { access_token: p.get('access_token') };
      }
      oauthToken = verifyData.access_token;
    } catch (e) {
      return errorResponse(provider, 'Token verification failed: ' + e.message, 500);
    }
    if (!oauthToken) {
      return errorResponse(provider, 'GitHub authorization code is invalid or already used', 400);
    }

    // 只有本仓库的协作者才配拿到 PAT。公开仓库任何人 GET 都返回 200，
    // 所以必须看 permissions.push，而不是只看状态码。
    let canPush = false;
    try {
      const repoResp = await fetch('https://api.github.com/repos/DAQIOT/daq-iot-website', {
        headers: {
          Authorization: 'token ' + oauthToken,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'daq-iot-cms-oauth',
        },
      });
      if (repoResp.ok) {
        const repo = await repoResp.json();
        canPush = !!(repo.permissions && repo.permissions.push);
      }
    } catch (e) {
      return errorResponse(provider, 'Repository permission check failed: ' + e.message, 500);
    }
    if (!canPush) {
      return errorResponse(
        provider,
        '当前 GitHub 账号对 DAQIOT/daq-iot-website 没有写入权限，拒绝下发固定令牌',
        403,
      );
    }

    // 鉴权通过：丢弃上面换到的 OAuth token，统一下发同一个固定 PAT。
    // PAT 与 OAuth 用户令牌相互独立，不受后者轮换影响，因此多设备不会再互相挤掉。
    return successResponse(provider, { token: fixedToken });
  }

  if (!code) {
    return errorResponse(provider, 'Missing authorization code from GitHub', 400);
  }

  try {
    const resp = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: env.CLIENT_ID,
        client_secret: env.CLIENT_SECRET,
        code: code,
        redirect_uri: url.origin + '/oauth/callback',
      }),
    });

    const text = await resp.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      const p = new URLSearchParams(text);
      data = {
        access_token: p.get('access_token'),
        error: p.get('error'),
        error_description: p.get('error_description'),
      };
    }

    const token = data.access_token;
    if (!token) {
      return errorResponse(
        provider,
        'GitHub token exchange failed: ' + JSON.stringify(data),
        400,
      );
    }

    // Decap NetlifyAuthenticator 要求 data 里有 token 字段
    return successResponse(provider, { token });
  } catch (e) {
    return errorResponse(provider, 'Function error: ' + e.message, 500);
  }
}

function successResponse(provider, payload) {
  const payloadJson = JSON.stringify(payload);
  const message = 'authorization:' + provider + ':success:' + payloadJson;
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Authorized</title>
</head>
<body>
  <p>Authorization successful. Returning to CMS...</p>
  <script>
    (function() {
      var message = ${JSON.stringify(message)};
      try {
        if (window.opener) {
          window.opener.postMessage(message, '*');
        }
      } catch (e) {
        document.body.innerHTML = '<pre>postMessage error: ' + e.message + '</pre>';
      }
      // 给主窗口 500ms 处理消息后再关闭弹窗
      setTimeout(function() {
        if (window.opener) window.close();
      }, 500);
    })();
  </script>
</body>
</html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

function errorResponse(provider, msg, status) {
  const payloadJson = JSON.stringify({ message: msg });
  const message = 'authorization:' + provider + ':error:' + payloadJson;
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>OAuth Error</title>
</head>
<body>
  <h2>OAuth Error</h2>
  <pre>${escapeHtml(msg)}</pre>
  <p>Close this window and try again.</p>
  <script>
    (function() {
      var message = ${JSON.stringify(message)};
      try {
        if (window.opener) {
          window.opener.postMessage(message, '*');
        }
      } catch (e) {}
    })();
  </script>
</body>
</html>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
