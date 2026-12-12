<?php

/** Sends transactional email through Brevo's REST API. */
class BrevoMailService
{
    public function sendBookingConfirmation(array $booking): bool
    {
        require_once __DIR__ . '/../config/environment.php';
        $apiKey = projectEnv('BREVO_API_KEY');
        $senderEmail = projectEnv('BREVO_SENDER_EMAIL');

        if (!is_string($apiKey) || trim($apiKey) === '' || !is_string($senderEmail) || !filter_var($senderEmail, FILTER_VALIDATE_EMAIL)) {
            return false;
        }

        if (!function_exists('curl_init') || !filter_var($booking['email'] ?? '', FILTER_VALIDATE_EMAIL)) {
            return false;
        }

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

        $payload = json_encode([
            'sender' => ['name' => $hotelName, 'email' => $senderEmail],
            'to' => [['email' => $booking['email'], 'name' => $booking['name']]],
            'subject' => 'Booking confirmed - #' . (int) $booking['id'],
            'htmlContent' => $html,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        if ($payload === false) {
            return false;
        }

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
        $curlError = curl_error($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
        curl_close($curl);

        if ($status >= 200 && $status < 300 && $response !== false) {
            error_log('Brevo HTTP status: ' . $status . '; Brevo result: accepted');
            return true;
        }

        $responseData = is_string($response) ? json_decode($response, true) : null;
        $apiMessage = is_array($responseData) && is_string($responseData['message'] ?? null)
            ? $responseData['message']
            : '';
        $diagnostic = $apiMessage !== '' ? $apiMessage : ($curlError !== '' ? $curlError : 'Brevo returned an unsuccessful response.');
        $diagnostic = str_replace([$apiKey, $senderEmail, (string) ($booking['email'] ?? '')], '[redacted]', $diagnostic);
        $diagnostic = preg_replace('/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i', '[email redacted]', $diagnostic);
        $diagnostic = preg_replace('/\b(api[-_ ]?key|authorization|password|secret|token)\b\s*[:=]\s*[^\s,;]+/i', '$1=[redacted]', $diagnostic);
        $diagnostic = preg_replace('/[\x00-\x1F\x7F]/', ' ', $diagnostic);
        $diagnostic = substr(trim((string) $diagnostic), 0, 240);
        error_log('Brevo HTTP status: ' . $status . '; Brevo error: ' . ($diagnostic !== '' ? $diagnostic : 'Brevo returned an unsuccessful response.'));

        return false;
    }
}
