<?php

class CheckinController extends Controller
{
    public function pass(): void
    {
        $u = $this->guard(['customer']);
        Http::json(['pass' => Checkin::pass((int)($this->body()['booking_id'] ?? 0), (int)$u['id'])]);
    }
    public function lookup(): void
    {
        $u = $this->guard(['owner']);
        Http::json(['booking' => Checkin::lookup((string)($this->body()['payload'] ?? ''), (int)$u['id'])]);
    }
    public function confirm(): void
    {
        $u = $this->guard(['owner']);
        Http::json(Checkin::confirm((string)($this->body()['payload'] ?? ''), (int)$u['id']));
    }
}
