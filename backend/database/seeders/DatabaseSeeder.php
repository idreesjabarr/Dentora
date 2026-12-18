<?php

namespace Database\Seeders;

use App\Models\ClinicalCategory;
use App\Models\ClinicalSpecialty;
use App\Models\ClinicalTag;
use App\Models\CommunityCategory;
use App\Models\CourseCategory;
use App\Models\Permission;
use App\Models\QuizCategory;
use App\Models\Role;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $permissionIds = [];

        foreach (config('rbac.permissions') as $slug => $name) {
            $permission = Permission::updateOrCreate(
                ['slug' => $slug],
                ['name' => $name, 'description' => null]
            );
            $permissionIds[$slug] = $permission->id;
        }

        foreach (config('rbac.roles') as $slug => $definition) {
            $role = Role::updateOrCreate(
                ['slug' => $slug],
                [
                    'name' => $definition['name'],
                    'description' => $definition['description'],
                    'is_administrative' => $definition['is_administrative'],
                ]
            );

            $slugs = $definition['permissions'];
            $ids = $slugs === ['*']
                ? array_values($permissionIds)
                : array_values(array_intersect_key($permissionIds, array_flip($slugs)));

            $role->permissions()->sync($ids);
        }

        $this->seedCategories();
        $this->seedClinical();
    }

    private function seedCategories(): void
    {
        $courseCategories = [
            ['slug' => 'dental-fundamentals', 'ku' => 'بنەڕەتەکانی ددانپزیشکی', 'ar' => 'أساسيات طب الأسنان', 'en' => 'Dental fundamentals'],
            ['slug' => 'restorative', 'ku' => 'ددانپزیشکی چاککردنەوە', 'ar' => 'طب الأسنان الترميمي', 'en' => 'Restorative dentistry'],
            ['slug' => 'endodontics', 'ku' => 'ئێندۆدۆنتیکس', 'ar' => 'علاج جذور الأسنان', 'en' => 'Endodontics'],
            ['slug' => 'orthodontics', 'ku' => 'ئۆرتۆدۆنتیکس', 'ar' => 'تقويم الأسنان', 'en' => 'Orthodontics'],
            ['slug' => 'periodontics', 'ku' => 'پێریۆدۆنتیکس', 'ar' => 'طب اللثة', 'en' => 'Periodontics'],
            ['slug' => 'oral-surgery', 'ku' => 'نەشتەرگەری دەم', 'ar' => 'جراحة الفم', 'en' => 'Oral surgery'],
        ];

        foreach ($courseCategories as $index => $item) {
            CourseCategory::updateOrCreate(
                ['slug' => $item['slug']],
                ['name_ku' => $item['ku'], 'name_ar' => $item['ar'], 'name_en' => $item['en'], 'position' => $index + 1]
            );
        }

        $quizCategories = [
            ['slug' => 'general-dentistry', 'ku' => 'زانستی گشتی ددانپزیشکی', 'ar' => 'معرفة عامة في طب الأسنان', 'en' => 'General dentistry'],
            ['slug' => 'dental-anatomy', 'ku' => 'ئەناتۆمیای ددان', 'ar' => 'تشريح الأسنان', 'en' => 'Dental anatomy'],
            ['slug' => 'oral-pathology', 'ku' => 'پاتۆلۆژیای دەم', 'ar' => 'أمراض الفم', 'en' => 'Oral pathology'],
            ['slug' => 'pharmacology', 'ku' => 'فارماکۆلۆژی', 'ar' => 'علم الأدوية', 'en' => 'Pharmacology'],
            ['slug' => 'clinical-skills', 'ku' => 'کارامەیی کلینیکی', 'ar' => 'المهارات السريرية', 'en' => 'Clinical skills'],
        ];

        foreach ($quizCategories as $index => $item) {
            QuizCategory::updateOrCreate(
                ['slug' => $item['slug']],
                ['name_ku' => $item['ku'], 'name_ar' => $item['ar'], 'name_en' => $item['en'], 'position' => $index + 1]
            );
        }

        $communityCategories = [
            ['slug' => 'general', 'ku' => 'گفتوگۆی گشتی', 'ar' => 'نقاش عام', 'en' => 'General discussion'],
            ['slug' => 'clinical-cases', 'ku' => 'حاڵەتە کلینیکییەکان', 'ar' => 'حالات سريرية', 'en' => 'Clinical cases'],
            ['slug' => 'study-resources', 'ku' => 'خوێندن و سەرچاوەکان', 'ar' => 'الدراسة والمصادر', 'en' => 'Study & resources'],
            ['slug' => 'questions', 'ku' => 'پرسیار و وەڵام', 'ar' => 'أسئلة وأجوبة', 'en' => 'Questions & answers'],
            ['slug' => 'announcements', 'ku' => 'ڕاگەیاندنەکان', 'ar' => 'إعلانات', 'en' => 'Announcements'],
        ];

        foreach ($communityCategories as $index => $item) {
            CommunityCategory::updateOrCreate(
                ['slug' => $item['slug']],
                ['name_ku' => $item['ku'], 'name_ar' => $item['ar'], 'name_en' => $item['en'], 'position' => $index + 1]
            );
        }
    }

    private function seedClinical(): void
    {
        $specialties = [
            ['restorative-dentistry', 'چاککردنەوەی ددان', 'طب الأسنان الترميمي', 'Restorative Dentistry', 'Educational cases on direct and indirect restorative care.'],
            ['endodontics', 'ئێندۆدۆنتیکس', 'علاج جذور الأسنان', 'Endodontics', 'Root canal diagnosis, shaping, obturation and retreatment cases.'],
            ['prosthodontics', 'پرۆستۆدۆنتیکس', 'تركيبات الأسنان', 'Prosthodontics', 'Fixed and removable prosthetic rehabilitation cases.'],
            ['periodontics', 'پێریۆدۆنتیکس', 'طب اللثة', 'Periodontics', 'Periodontal diagnosis, non-surgical and surgical therapy.'],
            ['orthodontics', 'ئۆرتۆدۆنتیکس', 'تقويم الأسنان', 'Orthodontics', 'Malocclusion assessment and orthodontic treatment cases.'],
            ['oral-surgery', 'نەشتەرگەری دەم', 'جراحة الفم', 'Oral Surgery', 'Exodontia, minor oral surgery and pre-prosthetic surgery.'],
            ['oral-maxillofacial-surgery', 'نەشتەرگەری دەم و ڕوخسار', 'جراحة الفم والوجه والفكين', 'Oral and Maxillofacial Surgery', 'Maxillofacial trauma, pathology and reconstructive cases.'],
            ['pediatric-dentistry', 'ددانپزیشکی منداڵان', 'طب أسنان الأطفال', 'Pediatric Dentistry', 'Preventive, restorative and behavioural paediatric care.'],
            ['oral-medicine', 'پزیشکی دەم', 'طب الفم', 'Oral Medicine', 'Mucosal, salivary and medically related oral conditions.'],
            ['oral-radiology', 'ڕادیۆلۆژیای دەم', 'أشعة الفم', 'Oral Radiology', 'Interpretation of intraoral and extraoral imaging.'],
            ['dental-implantology', 'ئیمپلانتەکانی ددان', 'زراعة الأسنان', 'Dental Implantology', 'Implant planning, surgery and restoration.'],
            ['esthetic-dentistry', 'ددانپزیشکی جوانکاری', 'طب الأسنان التجميلي', 'Esthetic Dentistry', 'Smile design, whitening and anterior esthetics.'],
            ['operative-dentistry', 'ددانپزیشکی کرداری', 'طب الأسنان العملي', 'Operative Dentistry', 'Caries management, cavity preparation and bonding.'],
            ['oral-pathology', 'پاتۆلۆژیای دەم', 'علم أمراض الفم', 'Oral Pathology', 'Benign and malignant oral disease with diagnostic work-up.'],
        ];

        foreach ($specialties as $index => [$slug, $ku, $ar, $en, $description]) {
            ClinicalSpecialty::updateOrCreate(
                ['slug' => $slug],
                [
                    'name_ku' => $ku,
                    'name_ar' => $ar,
                    'name_en' => $en,
                    'description_en' => $description,
                    'position' => $index + 1,
                    'is_active' => true,
                ]
            );
        }

        $categories = [
            ['case-report', 'ڕاپۆرتی حاڵەت', 'تقرير حالة', 'Case Report'],
            ['clinical-review', 'پێداچوونەوەی کلینیکی', 'مراجعة سريرية', 'Clinical Review'],
            ['technique', 'تەکنیک', 'تقنية', 'Technique'],
            ['educational-overview', 'پێشکەشکردنی فێرکاری', 'عرض تعليمي', 'Educational Overview'],
        ];

        foreach ($categories as $index => [$slug, $ku, $ar, $en]) {
            ClinicalCategory::updateOrCreate(
                ['slug' => $slug],
                ['name_ku' => $ku, 'name_ar' => $ar, 'name_en' => $en, 'position' => $index + 1, 'is_active' => true]
            );
        }

        $tags = [
            ['root-canal', 'کەناڵی ڕەگ', 'قناة الجذر', 'Root canal'],
            ['implant', 'ئیمپلانت', 'زراعة', 'Implant'],
            ['dental-caries', 'کەرمی ددان', 'تسوس الأسنان', 'Dental caries'],
            ['periodontitis', 'پێریۆدۆنتایت', 'التهاب اللثة', 'Periodontitis'],
            ['radiography', 'ڕادیۆگرافی', 'تصوير شعاعي', 'Radiography'],
            ['composite', 'کۆمپۆزیت', 'كومبوزيت', 'Composite'],
            ['crown', 'تاج', 'تاج', 'Crown'],
            ['extraction', 'ڕاکێشانی ددان', 'قلع الأسنان', 'Extraction'],
            ['pediatric', 'منداڵان', 'أطفال', 'Pediatric'],
            ['orthodontic', 'ئۆرتۆدۆنتیک', 'تقويم', 'Orthodontic'],
            ['cbct', 'CBCT', 'CBCT', 'CBCT'],
            ['esthetics', 'جوانکاری', 'تجميل', 'Esthetics'],
        ];

        foreach ($tags as [$slug, $ku, $ar, $en]) {
            ClinicalTag::updateOrCreate(
                ['slug' => $slug],
                ['name_ku' => $ku, 'name_ar' => $ar, 'name_en' => $en]
            );
        }
    }
}
