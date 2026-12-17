<?php

class Database
{
    private static ?PDO $pdo = null;
    private static int $transactionDepth = 0;
    private static function callRoutine(string $routine): void
    {
        $statement = self::pdo()->query("CALL $routine()");
        $statement->closeCursor();
    }

    public static function pdo(): PDO
    {
        if (!self::$pdo) {
            self::$pdo = new PDO('mysql:host=' . DB_HOST . ';port=' . DB_PORT . ';dbname=' . DB_NAME . ';charset=utf8mb4', DB_USER, DB_PASS, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
            ]);
            self::$pdo->exec("SET time_zone = '+07:00'");
            self::$pdo->exec('SET SESSION innodb_lock_wait_timeout = 10');
        }
        return self::$pdo;
    }

    public static function beginTransaction(): bool
    {
        if (self::$transactionDepth > 0) {
            self::requireTransaction();
            self::pdo()->exec('SAVEPOINT sannha_scope_' . self::$transactionDepth);
            self::$transactionDepth++;
            return true;
        }
        if (!self::pdo()->inTransaction()) {
            self::pdo()->exec('SET @sannha_tx_active = 0');
        }
        self::callRoutine('sannha_tx_begin');
        if (!self::pdo()->inTransaction()) {
            throw new RuntimeException('The database did not start the requested transaction.');
        }
        self::$transactionDepth = 1;
        return true;
    }

    public static function commit(): bool
    {
        self::requireTransaction();
        if (self::$transactionDepth > 1) {
            self::pdo()->exec('RELEASE SAVEPOINT sannha_scope_' . (self::$transactionDepth - 1));
            self::$transactionDepth--;
            return true;
        }
        self::callRoutine('sannha_tx_commit');
        self::$transactionDepth = 0;
        if (self::pdo()->inTransaction()) {
            throw new RuntimeException('The database transaction is still active after commit.');
        }
        return true;
    }

    public static function rollBack(): bool
    {
        if (!self::pdo()->inTransaction()) {
            self::$transactionDepth = 0;
            return false;
        }
        if (self::$transactionDepth > 1) {
            $savepoint = 'sannha_scope_' . (self::$transactionDepth - 1);
            self::pdo()->exec('ROLLBACK TO SAVEPOINT ' . $savepoint);
            self::pdo()->exec('RELEASE SAVEPOINT ' . $savepoint);
            self::$transactionDepth--;
            return true;
        }
        self::callRoutine('sannha_tx_rollback');
        self::$transactionDepth = 0;
        if (self::pdo()->inTransaction()) {
            throw new RuntimeException('The database transaction is still active after rollback.');
        }
        return true;
    }

    /** Commit the complete operation, including nested model writes, or undo it on error. */
    public static function transaction(callable $operation): mixed
    {
        $parentDepth = self::$transactionDepth;
        self::beginTransaction();
        try {
            $result = $operation();
            if (self::$transactionDepth !== $parentDepth + 1) {
                throw new LogicException('Unbalanced transaction scopes in database operation.');
            }
            self::commit();
            return $result;
        } catch (Throwable $error) {
            // A deadlock can make InnoDB roll back the entire transaction itself.
            if (!self::pdo()->inTransaction()) {
                self::$transactionDepth = 0;
                self::pdo()->exec('SET @sannha_tx_active = 0');
            }
            while (self::$transactionDepth > $parentDepth) {
                self::rollBack();
            }
            throw $error;
        }
    }

    private static function requireTransaction(): void
    {
        if (!self::pdo()->inTransaction() || self::$transactionDepth < 1) {
            self::$transactionDepth = 0;
            throw new LogicException('No managed database transaction is active.');
        }
    }

    public static function q(string $sql, array $parameters = []): PDOStatement
    {
        $statement = self::pdo()->prepare($sql);
        $statement->execute($parameters);
        return $statement;
    }
}
