#!/bin/sh
# ديبلوي الصفحات بس: ملفات الواجهة، وممنوع يلمس أي ملف داتا/حالة.
set -e
echo "قاعدة: content_plan.json · content_today.json · config.json · comments.json · matrix.json · metrics.json · views.json · status_seed.json — قراءة بس، ممنوع النقل أو الحذف."
sh "$(dirname "$0")/guard-data.sh"
