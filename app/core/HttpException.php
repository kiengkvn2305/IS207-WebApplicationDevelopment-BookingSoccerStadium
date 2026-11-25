<?php

/** An expected API failure; throwing lets transaction scopes roll back before responding. */
class HttpException extends RuntimeException
{
    public function __construct(string $message, public readonly int $status)
    {
        parent::__construct($message);
    }
}
