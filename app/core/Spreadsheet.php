<?php

/** A small, dependency-free XLSX writer. Strings are always literal cells, never formulas. */
class Spreadsheet
{
    public static function build(array $sheets): string
    {
        $xml = static fn ($value) => htmlspecialchars((string)$value, ENT_XML1 | ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $files = [];
        $types = '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>';
        $book = '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>';
        $rels = '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
        $index = 0;
        foreach ($sheets as $name => $rows) {
            $index++;
            $book .= '<sheet name="' . $xml($name) . '" sheetId="' . $index . '" r:id="rId' . $index . '"/>';
            $rels .= '<Relationship Id="rId' . $index . '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' . $index . '.xml"/>';
            $types .= '<Override PartName="/xl/worksheets/sheet' . $index . '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
            $sheet = '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultColWidth="22" defaultRowHeight="18"/><sheetData>';
            foreach ($rows as $rowIndex => $row) {
                $sheet .= '<row r="' . ($rowIndex + 1) . '">';
                foreach (array_values($row) as $column => $value) {
                    $letters = '';
                    for ($n = $column + 1; $n > 0; $n = intdiv($n - 1, 26)) { $letters = chr(65 + ($n - 1) % 26) . $letters; }
                    $cell = $letters . ($rowIndex + 1);
                    $sheet .= is_int($value) || is_float($value)
                        ? '<c r="' . $cell . '"><v>' . $value . '</v></c>'
                        : '<c r="' . $cell . '" t="inlineStr"><is><t xml:space="preserve">' . $xml(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', '', (string)$value)) . '</t></is></c>';
                }
                $sheet .= '</row>';
            }
            $files['xl/worksheets/sheet' . $index . '.xml'] = $sheet . '</sheetData></worksheet>';
        }
        $files['[Content_Types].xml'] = $types . '</Types>';
        $files['xl/workbook.xml'] = $book . '</sheets></workbook>';
        $files['xl/_rels/workbook.xml.rels'] = $rels . '</Relationships>';
        $files['_rels/.rels'] = '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
        $body = '';
        $central = '';
        foreach ($files as $name => $content) {
            $size = strlen($content);
            $crc = crc32($content);
            $offset = strlen($body);
            $body .= pack('VvvvvvVVVvv', 0x04034b50, 20, 0, 0, 0, 33, $crc, $size, $size, strlen($name), 0) . $name . $content;
            $central .= pack('VvvvvvvVVVvvvvvVV', 0x02014b50, 20, 20, 0, 0, 0, 33, $crc, $size, $size, strlen($name), 0, 0, 0, 0, 0, $offset) . $name;
        }
        return $body . $central . pack('VvvvvVVv', 0x06054b50, 0, 0, count($files), count($files), strlen($central), strlen($body), 0);
    }
}
