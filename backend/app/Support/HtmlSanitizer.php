<?php

namespace App\Support;

use DOMDocument;
use DOMElement;
use DOMNode;

/**
 * Allowlist HTML sanitiser for author-supplied clinical rich text.
 *
 * Only a small set of formatting tags survive; scripts, styles, embeds,
 * event-handler attributes, inline styles and unsafe URL schemes are removed.
 * The sanitiser is applied on write and again on output (defence in depth).
 */
class HtmlSanitizer
{
    private const ALLOWED_TAGS = [
        'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'h2', 'h3', 'h4',
        'ul', 'ol', 'li', 'blockquote', 'a', 'code', 'pre', 'hr', 'span', 'sub', 'sup',
    ];

    private const DROP_WITH_CONTENT = ['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'form', 'input', 'button', 'textarea', 'select', 'link', 'meta', 'head', 'title', 'template', 'noscript'];

    public static function clean(?string $html, int $maxLength = 200000): string
    {
        $html = (string) $html;

        if (trim($html) === '') {
            return '';
        }

        if (mb_strlen($html) > $maxLength) {
            $html = mb_substr($html, 0, $maxLength);
        }

        $previous = libxml_use_internal_errors(true);
        $dom = new DOMDocument('1.0', 'UTF-8');
        $wrapped = '<!DOCTYPE html><html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"></head><body><div id="__root">'.$html.'</div></body></html>';
        $dom->loadHTML($wrapped, LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD | LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
        libxml_clear_errors();
        libxml_use_internal_errors($previous);

        $root = $dom->getElementById('__root');
        if (! $root) {
            return self::plain($html);
        }

        self::walk($root);

        $out = '';
        foreach ($root->childNodes as $child) {
            $out .= $dom->saveHTML($child);
        }

        // Collapse script-ish artefacts that may have been encoded by the parser.
        $out = preg_replace('/\0|\x{FEFF}/u', '', $out) ?? $out;

        return trim($out);
    }

    /** Strip every tag and control character, for plain-text fields and display names. */
    public static function plain(?string $text, int $maxLength = 20000): string
    {
        $text = (string) $text;
        $text = preg_replace('#<(script|style)[^>]*>.*?</\1>#is', '', $text) ?? '';
        $text = strip_tags($text);
        $text = html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $text = strip_tags($text);
        $text = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $text) ?? '';
        $text = trim($text);

        return mb_strlen($text) > $maxLength ? mb_substr($text, 0, $maxLength) : $text;
    }

    private static function walk(DOMNode $node): void
    {
        $children = [];
        foreach ($node->childNodes as $child) {
            $children[] = $child;
        }

        foreach ($children as $child) {
            if ($child->nodeType === XML_COMMENT_NODE) {
                $node->removeChild($child);

                continue;
            }

            if ($child->nodeType === XML_TEXT_NODE) {
                continue;
            }

            if (! $child instanceof DOMElement) {
                $node->removeChild($child);

                continue;
            }

            $tag = strtolower($child->tagName);

            if (in_array($tag, self::DROP_WITH_CONTENT, true)) {
                $node->removeChild($child);

                continue;
            }

            self::walk($child);

            if (! in_array($tag, self::ALLOWED_TAGS, true)) {
                // Unwrap unknown tags but keep their (sanitised) children.
                while ($child->firstChild) {
                    $node->insertBefore($child->firstChild, $child);
                }
                $node->removeChild($child);

                continue;
            }

            // Remove every attribute except a safe subset on anchors.
            $attrs = [];
            foreach ($child->attributes as $attribute) {
                $attrs[] = $attribute->nodeName;
            }

            foreach ($attrs as $attrName) {
                $name = strtolower($attrName);
                if ($tag === 'a' && in_array($name, ['href', 'title', 'target', 'rel'], true)) {
                    continue;
                }
                $child->removeAttribute($attrName);
            }

            if ($tag === 'a') {
                $href = trim($child->getAttribute('href'));
                if (! self::isSafeUrl($href)) {
                    $child->removeAttribute('href');
                    $child->removeAttribute('target');
                } else {
                    $child->setAttribute('href', $href);
                    if (preg_match('#^https?://#i', $href)) {
                        $child->setAttribute('target', '_blank');
                        $child->setAttribute('rel', 'noopener noreferrer nofollow');
                    } else {
                        $child->removeAttribute('target');
                        $child->setAttribute('rel', 'noopener noreferrer');
                    }
                    $child->removeAttribute('title');
                }
            }
        }
    }

    public static function isSafeUrl(string $url): bool
    {
        $url = trim($url);

        if ($url === '' || strlen($url) > 2000) {
            return false;
        }

        // Reject control characters and whitespace-obfuscated schemes.
        if (preg_match('/[\x00-\x1F\x7F\s]/', $url)) {
            return false;
        }

        if (preg_match('#^(https?://|mailto:)#i', $url)) {
            return (bool) filter_var($url, FILTER_VALIDATE_URL) || str_starts_with(strtolower($url), 'mailto:');
        }

        // Relative URLs starting with a single slash are allowed.
        return str_starts_with($url, '/') && ! str_starts_with($url, '//');
    }
}
