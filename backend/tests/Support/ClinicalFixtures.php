<?php

namespace Tests\Support;

use App\Models\ClinicalCase;
use App\Models\ClinicalCategory;
use App\Models\ClinicalSpecialty;
use App\Models\User;

trait ClinicalFixtures
{
    protected function specialty(string $slug = 'endodontics'): ClinicalSpecialty
    {
        return ClinicalSpecialty::where('slug', $slug)->firstOrFail();
    }

    protected function category(string $slug = 'case-report'): ClinicalCategory
    {
        return ClinicalCategory::where('slug', $slug)->firstOrFail();
    }

    /**
     * Build a fully populated, publishable clinical case for the given author.
     */
    protected function makeCase(User $author, array $overrides = []): ClinicalCase
    {
        $defaults = [
            'author_id' => $author->id,
            'specialty_id' => $this->specialty()->id,
            'category_id' => $this->category()->id,
            'status' => ClinicalCase::STATUS_DRAFT,
            'language' => 'en',
            'title_en' => 'Endodontic management of a mandibular first molar with four canals',
            'title_ku' => null,
            'title_ar' => null,
            'summary_en' => 'An educational report describing canal negotiation and obturation.',
            'diagnosis' => 'Symptomatic irreversible pulpitis',
            'keywords' => 'root canal, molar, education',
            'difficulty' => 'intermediate',
            'overview' => '<p>This case describes the endodontic treatment of a mandibular first molar.</p>',
            'chief_complaint' => '<p>Spontaneous pain in the lower left molar for three days.</p>',
            'history' => '<p>No relevant medical history. No identifiable patient data.</p>',
            'examination' => [
                'extraoral' => '<p>No facial swelling.</p>',
                'intraoral' => '<p>Deep caries on tooth 36.</p>',
            ],
            'diagnostics' => [
                'clinical_findings' => '<p>Tenderness to percussion.</p>',
                'radiographic_findings' => '<p>Periapical radiolucency on the mesial root.</p>',
                'observations' => '<p>Four canal system identified.</p>',
                'differential' => ['Reversible pulpitis', 'Periodontal abscess'],
                'final_diagnosis' => 'Symptomatic irreversible pulpitis with symptomatic apical periodontitis',
            ],
            'treatment_planning' => [
                'objectives' => '<p>Eliminate infection and restore the tooth.</p>',
                'options' => '<p>Root canal treatment or extraction.</p>',
                'rationale' => '<p>The tooth is restorable.</p>',
                'considerations' => '<p>Four canals require careful negotiation.</p>',
                'limitations' => '<p>No follow-up beyond six months.</p>',
            ],
            'outcome' => [
                'immediate' => '<p>Tooth stable after obturation.</p>',
                'followup' => '<p>Symptom-free at six months.</p>',
                'observations' => '<p>Healing of periapical lesion.</p>',
                'complications' => '',
            ],
            'discussion' => '<p>Four-canalled mandibular molars are common and require careful technique.</p>',
            'learning_points' => ['Locate all canals before obturation.', 'Treat the tooth as soon as the diagnosis is confirmed.'],
            'references' => [
                ['label' => 'Textbook', 'citation' => 'Example educational reference without a DOI.', 'url' => 'https://example.org/reference'],
            ],
            'consent_confirmed' => true,
            'consent_confirmed_at' => now(),
            'submitted_at' => null,
            'approved_at' => null,
            'published_at' => null,
        ];

        $attributes = array_merge($defaults, $overrides);

        if ($attributes['status'] === ClinicalCase::STATUS_PUBLISHED && empty($attributes['published_at'])) {
            $attributes['published_at'] = now();
        }
        if (in_array($attributes['status'], [ClinicalCase::STATUS_SUBMITTED, ClinicalCase::STATUS_UNDER_REVIEW, ClinicalCase::STATUS_APPROVED, ClinicalCase::STATUS_REJECTED, ClinicalCase::STATUS_PUBLISHED], true) && empty($attributes['submitted_at'])) {
            $attributes['submitted_at'] = now();
        }
        if (in_array($attributes['status'], [ClinicalCase::STATUS_APPROVED, ClinicalCase::STATUS_PUBLISHED], true) && empty($attributes['approved_at'])) {
            $attributes['approved_at'] = now();
        }

        $case = ClinicalCase::create($attributes);

        if (! isset($overrides['_no_step'])) {
            $case->steps()->create([
                'title' => 'Access cavity preparation',
                'description' => '<p>Open the access cavity and locate the canals.</p>',
                'position' => 1,
            ]);
        }

        return $case;
    }

    protected function makePublishedCase(User $author, array $overrides = []): ClinicalCase
    {
        return $this->makeCase($author, array_merge(['status' => ClinicalCase::STATUS_PUBLISHED], $overrides));
    }

    protected function makeSubmittedCase(User $author, array $overrides = []): ClinicalCase
    {
        return $this->makeCase($author, array_merge(['status' => ClinicalCase::STATUS_SUBMITTED], $overrides));
    }
}
