<?php
/**
 * Libdex — sending email (replies to enquiries, notifications, acknowledgements).
 * Uses the company mailbox over SMTP when it is set in Admin → Website & company → Email
 * (Hostinger: smtp.hostinger.com, port 465, SSL), otherwise PHP mail().
 */
declare(strict_types=1);

function mail_from(): array
{
    $host = preg_replace('~^www\.~', '', (string) (parse_url(abs_url(''), PHP_URL_HOST) ?: 'libdexltd.com'));
    $addr = setting('mail_from') ?: (setting('smtp_user') ?: 'no-reply@' . $host);
    return [$addr, setting('mail_from_name', 'Libdex Ltd')];
}

function mail_clean(string $s): string
{
    return trim(str_replace(["\r", "\n", "\0"], ' ', $s));
}

function mail_header_encode(string $s): string
{
    return preg_match('~[^\x20-\x7e]~', $s) ? '=?UTF-8?B?' . base64_encode($s) . '?=' : $s;
}

/** The branded HTML version of a plain-text email. */
function mail_html(string $text, string $quoted = '', ?array $button = null): string
{
    $paras = '';
    foreach (preg_split("~\R{2,}~", trim($text)) as $p) {
        // Links in the text become clickable in the HTML part.
        $html = preg_replace('~https?://[^\s<>"]+~', '<a href="$0" style="color:#0b57d0;word-break:break-all">$0</a>', e($p));
        $paras .= '<p style="margin:0 0 14px;line-height:1.6">' . nl2br($html) . '</p>';
    }
    if ($button && !empty($button[1])) {
        $paras .= '<p style="margin:22px 0"><a href="' . e($button[1]) . '" style="display:inline-block;background:#f28a12;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:8px">' . e($button[0]) . '</a></p>';
    }
    $q = $quoted !== '' ? '<div style="margin-top:22px;padding:12px 16px;border-left:3px solid #d5deeb;color:#5b6b82;font-size:13px">' . nl2br(e($quoted)) . '</div>' : '';
    $logo = abs_url('assets/img/logo-email.png');
    $site = abs_url('');
    return '<!doctype html><html><body style="margin:0;background:#f3f6fb;font-family:Arial,Helvetica,sans-serif;color:#1b2a41">'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f6fb;padding:24px 10px"><tr><td align="center">'
        . '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e3e9f2">'
        . '<tr><td style="padding:22px 28px;border-bottom:3px solid #f28a12"><a href="' . e($site) . '"><img src="' . e($logo) . '" width="180" alt="Libdex Ltd" style="display:block;border:0"></a></td></tr>'
        . '<tr><td style="padding:26px 28px;font-size:15px">' . $paras . $q . '</td></tr>'
        . '<tr><td style="padding:16px 28px;background:#0a1f3c;color:#9fb2cf;font-size:12px;line-height:1.6">Libdex Ltd · Libdex Merchants Ltd (Kenya) · Libdex Import and Export Ltd (Ethiopia) · iTrackzen<br><a href="' . e($site) . '" style="color:#ffb020">' . e(preg_replace('~^https?://~', '', rtrim($site, '/'))) . '</a></td></tr>'
        . '</table></td></tr></table></body></html>';
}

/**
 * Sends an email. $o: reply_to, quoted (original message shown under the reply), bcc.
 * Returns [bool ok, string error].
 */
function send_mail(string $to, string $subject, string $text, array $o = []): array
{
    $to = mail_clean($to);
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) {
        return [false, 'The email address is not valid.'];
    }
    [$from, $fromName] = mail_from();
    $subject = mail_clean($subject);
    $replyTo = mail_clean((string) ($o['reply_to'] ?? setting('mail_reply_to', contact_email())));
    $boundary = 'ldx' . bin2hex(random_bytes(8));
    $host = substr(strrchr($from, '@') ?: '@libdexltd.com', 1);
    $headers = [
        'Date: ' . date('r'),
        'From: ' . mail_header_encode($fromName) . ' <' . $from . '>',
        'Reply-To: ' . $replyTo,
        'Message-ID: <' . bin2hex(random_bytes(12)) . '@' . $host . '>',
        'MIME-Version: 1.0',
        'Content-Type: multipart/alternative; boundary="' . $boundary . '"',
        'X-Mailer: Libdex Admin',
    ];
    if (!empty($o['bcc']) && filter_var($o['bcc'], FILTER_VALIDATE_EMAIL)) {
        $headers[] = 'Bcc: ' . mail_clean($o['bcc']);
    }
    $plain = $text . (($o['quoted'] ?? '') !== '' ? "\n\n----- Original message -----\n" . $o['quoted'] : '');
    $body = "--$boundary\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
        . chunk_split(base64_encode($plain))
        . "--$boundary\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
        . chunk_split(base64_encode(mail_html($text, (string) ($o['quoted'] ?? ''), $o['button'] ?? null)))
        . "--$boundary--\r\n";

    if (setting('smtp_host') !== '' && setting('smtp_user') !== '') {
        $all = array_merge(['To: ' . $to, 'Subject: ' . mail_header_encode($subject)], array_filter($headers, fn ($h) => !str_starts_with($h, 'Bcc:')));
        $rcpt = [$to];
        if (!empty($o['bcc']) && filter_var($o['bcc'], FILTER_VALIDATE_EMAIL)) {
            $rcpt[] = mail_clean($o['bcc']);
        }
        return smtp_send($from, $rcpt, implode("\r\n", $all) . "\r\n\r\n" . $body);
    }
    $ok = @mail($to, mail_header_encode($subject), $body, implode("\r\n", $headers), '-f' . $from);
    return [$ok, $ok ? '' : 'The server could not send the email. Set up the company mailbox (SMTP) in Website & company → Email.'];
}

/** Minimal SMTP client (AUTH LOGIN over SSL or STARTTLS). */
function smtp_send(string $from, array $rcpt, string $data): array
{
    $host = setting('smtp_host');
    $port = (int) setting('smtp_port', '465');
    $secure = setting('smtp_secure', 'ssl');
    $ctx = stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'SNI_enabled' => true]]);
    $fp = @stream_socket_client(($secure === 'ssl' ? 'ssl://' : 'tcp://') . $host . ':' . $port, $errno, $errstr, 15, STREAM_CLIENT_CONNECT, $ctx);
    if (!$fp) {
        return [false, "Could not connect to $host:$port" . ($errstr !== '' ? " ($errstr)" : '') . '. Check the mail server, port and security setting (Hostinger: smtp.hostinger.com, 465, SSL).'];
    }
    stream_set_timeout($fp, 20);
    $read = function () use ($fp): string {
        $out = '';
        while (($line = fgets($fp, 1024)) !== false) {
            $out .= $line;
            if (strlen($line) < 4 || $line[3] !== '-') {
                break;
            }
        }
        return $out;
    };
    $cmd = function (string $c, array $ok) use ($fp, $read): string {
        if ($c !== '') {
            fwrite($fp, $c . "\r\n");
        }
        $r = $read();
        if (!in_array((int) substr($r, 0, 3), $ok, true)) {
            throw new RuntimeException(trim($r) ?: 'No answer from the mail server.');
        }
        return $r;
    };
    try {
        $cmd('', [220]);
        $ehlo = 'EHLO ' . (parse_url(abs_url(''), PHP_URL_HOST) ?: 'localhost');
        $cmd($ehlo, [250]);
        if ($secure === 'tls') {
            $cmd('STARTTLS', [220]);
            if (!stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT)) {
                throw new RuntimeException('Could not start TLS.');
            }
            $cmd($ehlo, [250]);
        }
        $cmd('AUTH LOGIN', [334]);
        $cmd(base64_encode(setting('smtp_user')), [334]);
        try {
            $cmd(base64_encode(smtp_password()), [235]);
        } catch (RuntimeException $e) {
            throw new RuntimeException('The mailbox address or password was not accepted.');
        }
        $cmd('MAIL FROM:<' . $from . '>', [250]);
        foreach ($rcpt as $r) {
            $cmd('RCPT TO:<' . $r . '>', [250, 251]);
        }
        $cmd('DATA', [354]);
        $data = preg_replace('~^\.~m', '..', str_replace(["\r\n", "\n"], ["\n", "\r\n"], $data));
        $cmd($data . "\r\n.", [250]);
        fwrite($fp, "QUIT\r\n");
        fclose($fp);
        return [true, ''];
    } catch (RuntimeException $e) {
        @fclose($fp);
        return [false, 'Mail server: ' . $e->getMessage()];
    }
}

/** The SMTP password is stored encrypted with the app secret, never in plain text. */
function smtp_password(): string
{
    return secret_decrypt((string) setting('smtp_pass'));
}

function smtp_password_store(string $plain): string
{
    return secret_encrypt($plain);
}

/** AES-256-CBC with the app key; used for the SMTP password and two-step sign-in secrets. */
function secret_encrypt(string $plain): string
{
    $key = hash('sha256', mail_secret(), true);
    $iv = random_bytes(16);
    return 'enc:' . base64_encode($iv . openssl_encrypt($plain, 'aes-256-cbc', $key, OPENSSL_RAW_DATA, $iv));
}

function secret_decrypt(string $v): string
{
    if ($v === '' || !str_starts_with($v, 'enc:')) {
        return $v;
    }
    $raw = base64_decode(substr($v, 4), true) ?: '';
    $key = hash('sha256', mail_secret(), true);
    $out = openssl_decrypt(substr($raw, 16), 'aes-256-cbc', $key, OPENSSL_RAW_DATA, substr($raw, 0, 16));
    return $out === false ? '' : $out;
}

function mail_secret(): string
{
    // app_key is written by the installer; older installs fall back to a value unique to this server.
    return (string) (config('app_key') ?: (__FILE__ . '|' . config('installed', '') . '|' . php_uname('n')));
}
