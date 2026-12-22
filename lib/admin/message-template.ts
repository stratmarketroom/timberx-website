// Local universal layout. No updates to Leeloo.
export const messageTemplate =
  '<!doctype html>\n<html lang="uk" dir="ltr">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <meta name="color-scheme" content="light">\n  <title>{tx_letter_subject}</title>\n  <style>\n    @media only screen and (max-width:520px) {\n      .pad {padding-left:22px!important;padding-right:22px!important}\n      .title {font-size:25px!important;line-height:31px!important}\n      .outer {padding:8px!important}\n    }\n  </style>\n</head>\n<body style="margin:0;padding:0;background:#f3f2ef;color:#192336;font-family:Arial,Helvetica,sans-serif">\n<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f3f2ef">\n<tr><td class="outer" align="center" style="padding:28px 12px">\n<!--[if mso]><table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0"><tr><td><![endif]-->\n<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="max-width:600px;table-layout:fixed;border-radius:12px;font-family:Arial,Helvetica,sans-serif">\n  <tr><td class="pad" style="padding:24px 38px 20px">\n    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">\n      <tr>\n        <td width="94" valign="middle"><a target="_blank" rel="noopener noreferrer" href="https://www.timberx.com.ua/"><img src="https://www.timberx.com.ua/images/logo/timberx-factory-logo-cropped.png" width="84" height="70" alt="TimberX" style="border:0;display:block;color:#192336;font-size:16px"></a></td>\n        <td align="right" valign="middle" style="font:14px/21px Arial,sans-serif;color:#505967">Дерев’яні конструкції<br>та покрівельні ферми</td>\n      </tr>\n    </table>\n  </td></tr>\n  <tr><td height="4" bgcolor="#ed911d" style="height:4px;line-height:4px;font-size:1px">&nbsp;</td></tr>\n  <tr><td class="pad" style="padding:30px 38px 0;color:#192336;font:16px/25px Arial,sans-serif;overflow-wrap:anywhere">\n    <h1 class="title" style="margin:0 0 23px;font:700 29px/36px Arial,sans-serif;color:#192336;word-wrap:break-word">{tx_letter_subject}</h1>\n    <div style="white-space:pre-line;word-wrap:break-word">{tx_letter_body}</div>\n  </td></tr>\n  <tr><td class="pad" style="padding:14px 38px 26px;font:16px Arial,sans-serif;overflow-wrap:anywhere">\n    {tx_letter_extras}\n  </td></tr>\n  <tr><td class="pad" bgcolor="#192336" style="padding:23px 38px 25px;border-radius:0 0 12px 12px;color:#ffffff;font:15px/25px Arial,sans-serif">\n    <p style="margin:0 0 10px;font-size:16px">З повагою, <strong>команда TimberX</strong></p>\n    Телефон: <a href="tel:+380674121310" style="color:#ffffff;text-decoration:none">+38 (067) 412 13 10</a><br>\n    Email: <a href="mailto:sales@timberx.com.ua" style="color:#ffffff;text-decoration:underline">sales@timberx.com.ua</a><br>\n    Сайт: <a href="https://www.timberx.com.ua/" style="color:#ffb65f;text-decoration:underline">www.timberx.com.ua</a>\n  </td></tr>\n</table>\n<!--[if mso]></td></tr></table><![endif]-->\n</td></tr></table>\n</body>\n</html>\n';

// One template for the configured Leeloo keyword slots. No template upload here.
export const universalLeelooTemplate = messageTemplate
  .replace(
    "{tx_letter_body}",
    Array.from(
      { length: 8 },
      (_, i) => "{tx_letter_body_" + (i + 1) + "}",
    ).join(""),
  )
  .replace(
    "{tx_letter_extras}",
    '<div style="display:{tx_pack_display}"><a style="display:inline-block;background:#ffae52;color:#192336;padding:14px 18px;font-weight:bold;text-decoration:none" href="{tx_pack_url}">Переглянути документи</a><p>Якщо кнопка не працює, скопіюйте це посилання й відкрийте його в браузері.</p><a style="word-break:break-all" href="{tx_pack_url}">{tx_pack_url}</a><p>Доступ до {tx_pack_until} за Києвом</p></div>' +
      Array.from(
        { length: 6 },
        (_, i) =>
          '<p style="display:{tx_letter_display_' +
          (i + 1) +
          '}"><a href="{tx_letter_url_' +
          (i + 1) +
          '}">{tx_letter_label_' +
          (i + 1) +
          "}</a></p>",
      ).join(""),
  );
