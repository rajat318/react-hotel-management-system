<?php

/** Sends transactional email through Brevo's REST API. */
class BrevoMailService
{
    public function sendBookingConfirmation(array $booking): bool
    {
        $hotelName = (string) ($booking['hotel_name'] ?? 'Hotel Management System');
        $escape = static fn($value): string => htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $html = '<!doctype html><html><body style="margin:0;background:#f5f3ef;font-family:Arial,sans-serif;color:#242424">'
            . '<div style="max-width:600px;margin:32px auto;background:#fff;border-radius:12px;overflow:hidden">'
            . '<div style="padding:24px 32px;background:#1a1f3a;color:#fff;font-size:20px;font-weight:bold">' . $escape($hotelName) . '</div>'
            . '<div style="padding:32px"><h1 style="margin-top:0;color:#1a1f3a">Booking Confirmed</h1>'
            . '<p>Hello ' . $escape($booking['name']) . ',</p><p>Your hotel booking has been successfully confirmed.</p>'
            . '<h2 style="font-size:18px">Booking Details</h2><table style="width:100%;border-collapse:collapse">'
            . '<tr><td style="padding:8px;border-bottom:1px solid #eee">Booking ID</td><td style="padding:8px;border-bottom:1px solid #eee">#' . $escape($booking['id']) . '</td></tr>'
            . '<tr><td style="padding:8px;border-bottom:1px solid #eee">Room</td><td style="padding:8px;border-bottom:1px solid #eee">' . $escape($booking['room']) . '</td></tr>'
            . '<tr><td style="padding:8px;border-bottom:1px solid #eee">Check-in</td><td style="padding:8px;border-bottom:1px solid #eee">' . $escape($booking['check_in']) . '</td></tr>'
            . '<tr><td style="padding:8px;border-bottom:1px solid #eee">Check-out</td><td style="padding:8px;border-bottom:1px solid #eee">' . $escape($booking['check_out']) . '</td></tr>'
            . '<tr><td style="padding:8px;border-bottom:1px solid #eee">Guests</td><td style="padding:8px;border-bottom:1px solid #eee">' . $escape($booking['guests']) . '</td></tr>'
            . '<tr><td style="padding:8px">Total amount</td><td style="padding:8px">&#8377;' . $escape(number_format((float) $booking['total_price'], 2)) . '</td></tr>'
            . '</table><p style="margin-top:28px">Thank you for choosing ' . $escape($hotelName) . '.</p>'
            . '<p>Regards,<br>' . $escape($hotelName) . '</p></div></div></body></html>';

        return $this->sendTransactionalEmail(
            $hotelName,
            ['email' => $booking['email'], 'name' => $booking['name']],
            'Booking confirmed - #' . (int) $booking['id'],
            $html
        );
    }

    public function sendPasswordReset(string $email, string $resetUrl, int $expiresInMinutes): bool
    {
        $url = htmlspecialchars($resetUrl, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $html = '<h1>Reset your password</h1><p>Use this link to choose a new password for your Grand Azure Hotel account.</p>'
            . '<p><a href="' . $url . '" rel="noreferrer">Reset password</a></p>'
            . '<p>This link expires in ' . $expiresInMinutes . ' minutes and can be used once.</p>'
            . '<p>If you did not request a reset, you can ignore this message.</p>';

        return $this->sendTransactionalEmail(
            'Grand Azure Hotel',
            ['email' => $email, 'contactPixelTrackingConsent' => false],
            'Reset your Grand Azure Hotel password',
            $html
        );
    }

    private function sendTransactionalEmail(string $senderName, array $recipient, string $subject, string $html): bool
    {
        require_once __DIR__ . '/../config/environment.php';
        if (projectEnv('BREVO_ENABLED', 'false') !== 'true') {
            return false;
        }
        $apiKey = projectEnv('BREVO_API_KEY');
        $senderEmail = projectEnv('BREVO_SENDER_EMAIL');
        if (trim($apiKey) === '' || !filter_var($senderEmail, FILTER_VALIDATE_EMAIL)
            || !filter_var($recipient['email'] ?? '', FILTER_VALIDATE_EMAIL) || !function_exists('curl_init')) {
            return false;
        }

        $payload = json_encode([
            'sender' => ['email' => $senderEmail, 'name' => $senderName],
            'to' => [$recipient],
            'subject' => $subject,
            'htmlContent' => $html,
        ], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        $curl = curl_init('https://api.brevo.com/v3/smtp/email');
        if ($curl === false) {
            return false;
        }

        curl_setopt_array($curl, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $payload,
            CURLOPT_HTTPHEADER => [
                'accept: application/json',
                'api-key: ' . $apiKey,
                'content-type: application/json',
            ],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => 15,
        ]);
        $response = curl_exec($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
        curl_close($curl);

        // Provider diagnostics may echo the email content, so log status only.
        if ($response === false || $status < 200 || $status >= 300) {
            error_log('Brevo transactional email failed with HTTP status ' . $status . '.');
            return false;
        }
        return true;
    }
}
