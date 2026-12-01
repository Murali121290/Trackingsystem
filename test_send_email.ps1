# Usage: .\test_send_email.ps1 -Subject "My test issue" -Sender "employee@s4carlisle.com" -Body "Testing body..."

param (
    [string]$Sender = "employee@s4carlisle.com",
    [string]$SenderName = "Employee Name",
    [string]$Subject = "Sample Employee Issue",
    [string]$Body = "Hi Team, this is a test email sent to support.",
    [string]$Mailbox = "peoplehub",
    [string]$Priority = "medium"
)

$payload = @{
    sender_name = $SenderName
    sender_email = $Sender
    subject = $Subject
    body_text = $Body
    mailbox = $Mailbox
    priority = $Priority
} | ConvertTo-Json

try {
    $res = Invoke-RestMethod -Uri "http://localhost:7000/api/v1/webhook/incoming-email" -Method Post -ContentType "application/json" -Body $payload
    Write-Host "Success! Ticket Created:" -ForegroundColor Green
    Write-Host "  Ticket ID:        $($res.ticket_id)" -ForegroundColor Cyan
    Write-Host "  Matched Employee: $($res.employee_matched)" -ForegroundColor Yellow
    Write-Host "  Created At:       $($res.created_at)"
    Write-Host "`nView the ticket now at: http://localhost:7000" -ForegroundColor Green
} catch {
    Write-Host "Error sending email webhook: $_" -ForegroundColor Red
}
