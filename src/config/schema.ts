import { z } from 'zod';

import { REPOSITORY_CATEGORY_IDS } from '../types/repository';
import { SITE_VIEW_IDS } from '../types/view';

const repositoryFullNamePattern = /^[^/\s]+\/[^/\s]+$/;
const contentIdPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const localPathPattern = /^\//;
const nonEmptyString = z.string().trim().min(1);
const optionalPublicValue = z.string().trim();
const emptyOrUrl = z.union([z.literal(''), z.url()]);
const emptyOrEmail = z.union([z.literal(''), z.email()]);
const repositoryFullName = z
  .string()
  .trim()
  .regex(repositoryFullNamePattern, 'Expected an owner/repository value');
const siteViewId = z.enum(SITE_VIEW_IDS);
const localAssetPath = z
  .string()
  .trim()
  .regex(localPathPattern, 'Expected a public asset path beginning with "/"');

const cvThemeDocumentSchema = z
  .object({
    source_path: nonEmptyString,
    output_filename: z
      .string()
      .trim()
      .regex(/^[^/\\]+\.pdf$/i, 'Expected a PDF filename')
  })
  .strict();

const configuredImageSchema = z
  .object({
    src: localAssetPath,
    alt: z.string().trim()
  })
  .strict()
  .superRefine((image, context) => {
    if (image.src.length > 0 && image.alt.length === 0) {
      context.addIssue({
        code: 'custom',
        path: ['alt'],
        message: 'A meaningful configured image requires descriptive alternative text'
      });
    }
  });

const repositoryOverrideSchema = z
  .object({
    title: nonEmptyString.optional(),
    description: z.string().trim().optional(),
    category: z.enum(REPOSITORY_CATEGORY_IDS).optional(),
    featured_order: z.number().int().positive().optional(),
    tags: z.array(nonEmptyString).optional(),
    icon: nonEmptyString.optional(),
    accent: nonEmptyString.optional(),
    image: localAssetPath.optional(),
    image_alt: z.string().trim().optional(),
    demo_url: emptyOrUrl.optional(),
    hidden: z.boolean().optional(),
    view: siteViewId.optional()
  })
  .strict()
  .superRefine((override, context) => {
    if (override.image && !override.image_alt) {
      context.addIssue({
        code: 'custom',
        path: ['image_alt'],
        message: 'A repository image requires descriptive image_alt text'
      });
    }

    if (override.image_alt && !override.image) {
      context.addIssue({
        code: 'custom',
        path: ['image_alt'],
        message: 'image_alt can only be set when image is configured'
      });
    }
  });

const githubAccountSchema = z
  .object({
    login: nonEmptyString,
    type: z.enum(['user', 'organization']),
    label: nonEmptyString,
    enabled: z.boolean(),
    view: siteViewId.optional()
  })
  .strict();

const blogCategorySchema = z
  .object({
    id: z.enum(['work', 'personal', 'passion']),
    label: nonEmptyString,
    description: nonEmptyString
  })
  .strict();

const identitySchema = z
  .object({
    full_name: nonEmptyString,
    display_name: nonEmptyString,
    initials: z
      .string()
      .trim()
      .regex(/^[A-Z]{2,5}$/, 'Expected two to five uppercase initials'),
    primary_role: nonEmptyString,
    secondary_role: nonEmptyString,
    location: nonEmptyString
  })
  .strict();

const contentId = z
  .string()
  .trim()
  .regex(contentIdPattern, 'Expected a lowercase kebab-case identifier');

const monthDateSchema = z
  .object({
    year: z.number().int().min(1900).max(2200),
    month: z.number().int().min(1).max(12)
  })
  .strict();

const monthDateValue = (date: z.infer<typeof monthDateSchema>): number =>
  date.year * 12 + date.month;

const abbreviationSchema = z
  .object({
    term: z
      .string()
      .trim()
      .regex(/^[A-Z][A-Z0-9-]*$/, 'Expected an uppercase technical abbreviation'),
    expansion: nonEmptyString
  })
  .strict();

/** A headline number for one role, such as "4" test engineers led. */
const experienceMetricSchema = z
  .object({
    value: nonEmptyString,
    label: nonEmptyString
  })
  .strict();

/**
 * A measured before-and-after change a role delivered. Improvements that share an `id` across
 * roles form a trajectory on About; `before_hours` and `after_hours` scale its bars, so set them
 * only for wall-clock durations that can be compared honestly.
 */
const experienceImprovementSchema = z
  .object({
    id: contentId,
    subject: nonEmptyString,
    before: nonEmptyString,
    after: nonEmptyString,
    before_hours: z.number().positive().optional(),
    after_hours: z.number().positive().optional()
  })
  .strict()
  .superRefine((improvement, context) => {
    const { before_hours: before, after_hours: after } = improvement;
    if ((before === undefined) !== (after === undefined)) {
      context.addIssue({
        code: 'custom',
        path: ['after_hours'],
        message: 'before_hours and after_hours must be set together'
      });
    }
    if (before !== undefined && after !== undefined && after >= before) {
      context.addIssue({
        code: 'custom',
        path: ['after_hours'],
        message: 'An improvement must take less time after than before'
      });
    }
  });

const experienceItemSchema = z
  .object({
    id: contentId,
    company: nonEmptyString,
    role: nonEmptyString,
    /** The team or product line, such as "Radar ESM & RWR Systems". */
    team: optionalPublicValue.default(''),
    location: nonEmptyString,
    start_date: monthDateSchema,
    end_date: monthDateSchema.nullable(),
    current: z.boolean(),
    summary: nonEmptyString,
    responsibilities: z.array(nonEmptyString).min(1),
    technologies: z.array(nonEmptyString).min(1),
    /** Ways of working that are not tools, such as "Team leadership". */
    practices: z.array(nonEmptyString).default([]),
    standards: z.array(nonEmptyString),
    abbreviations: z.array(abbreviationSchema),
    metrics: z.array(experienceMetricSchema).max(4).default([]),
    improvements: z.array(experienceImprovementSchema).default([]),
    featured: z.boolean()
  })
  .strict()
  .superRefine((experience, context) => {
    if (experience.current && experience.end_date !== null) {
      context.addIssue({
        code: 'custom',
        path: ['end_date'],
        message: 'Current experience must not define an end date'
      });
    }
    if (!experience.current && experience.end_date === null) {
      context.addIssue({
        code: 'custom',
        path: ['end_date'],
        message: 'Past experience requires an end date'
      });
    }
    if (
      experience.end_date &&
      monthDateValue(experience.end_date) < monthDateValue(experience.start_date)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['end_date'],
        message: 'Experience end date must not precede its start date'
      });
    }
  });

const thesisSchema = z
  .object({
    title: optionalPublicValue.default(''),
    area: optionalPublicValue.default(''),
    repository: emptyOrUrl,
    /** One or two sentences for the Research home's thesis dossier. */
    summary: optionalPublicValue.default(''),
    keywords: z.array(nonEmptyString).max(6).default([]),
    /** Core tools, shown as one `module load` line on the current research job card. */
    tools: z.array(nonEmptyString).max(5).default([])
  })
  .strict()
  .superRefine((thesis, context) => {
    if (!thesis.title && !thesis.area) {
      context.addIssue({
        code: 'custom',
        path: ['title'],
        message: 'Education thesis data requires a title or area'
      });
    }
  });

/** A track of selected courses, shown as one `module avail` group on the Research home. */
const courseTrackSchema = z
  .object({
    track: nonEmptyString,
    courses: z.array(nonEmptyString).min(1).max(6)
  })
  .strict();

const educationItemSchema = z
  .object({
    id: contentId,
    level: z.enum(['master', 'bachelor']),
    degree: nonEmptyString,
    institution: nonEmptyString,
    curriculum: optionalPublicValue.default(''),
    start_date: monthDateSchema,
    end_date: monthDateSchema.nullable(),
    current: z.boolean(),
    focus_topics: z.array(nonEmptyString).min(1),
    thesis: thesisSchema,
    /** A curated selection of courses, not the full transcript. */
    courses: z.array(courseTrackSchema).max(4).default([]),
    /** Selected courses still in progress; each must appear in `courses`. */
    courses_in_progress: z.array(nonEmptyString).default([])
  })
  .strict()
  .superRefine((education, context) => {
    const listed = new Set(education.courses.flatMap((track) => track.courses));
    education.courses_in_progress.forEach((course, index) => {
      if (!listed.has(course)) {
        context.addIssue({
          code: 'custom',
          path: ['courses_in_progress', index],
          message: `In-progress course "${course}" is not listed in courses`
        });
      }
    });
    if (education.current && education.end_date !== null) {
      context.addIssue({
        code: 'custom',
        path: ['end_date'],
        message: 'Current education must not define an end date'
      });
    }
    if (!education.current && education.end_date === null) {
      context.addIssue({
        code: 'custom',
        path: ['end_date'],
        message: 'Completed education requires an end date'
      });
    }
    if (
      education.end_date &&
      monthDateValue(education.end_date) < monthDateValue(education.start_date)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['end_date'],
        message: 'Education end date must not precede its start date'
      });
    }
  });

const skillGroupSchema = z
  .object({
    id: contentId,
    label: nonEmptyString,
    context: z.enum(['cv', 'academic']),
    items: z.array(nonEmptyString).min(1)
  })
  .strict();

const languageSchema = z
  .object({
    name: nonEmptyString,
    proficiency: nonEmptyString
  })
  .strict();

/** `secret` draws the title redacted: the tool is announced as coming, not described. */
export const ECOSYSTEM_TOOL_STATUSES = ['planned', 'restarting', 'secret'] as const;
export const ROADMAP_STATUSES = ['shipped', 'next', 'later'] as const;

/** An ecosystem tool without a public repository: shown with its status and no link. */
const ecosystemToolSchema = z
  .object({
    id: contentId,
    title: nonEmptyString,
    description: nonEmptyString,
    status: z.enum(ECOSYSTEM_TOOL_STATUSES),
    technologies: z.array(nonEmptyString).default([])
  })
  .strict();

const roadmapStepSchema = z
  .object({
    label: nonEmptyString,
    status: z.enum(ROADMAP_STATUSES)
  })
  .strict();

const highlightLinkSchema = z
  .object({
    label: nonEmptyString,
    href: z.url()
  })
  .strict();

const highlightSchema = z
  .object({
    id: contentId,
    kind: z.enum(['open-source', 'project']),
    title: nonEmptyString,
    summary: nonEmptyString,
    details: z.array(nonEmptyString),
    technologies: z.array(nonEmptyString).min(1),
    repository: repositoryFullName,
    /** The upstream project an open-source highlight contributes to, when it is not `repository`. */
    upstream: z
      .object({
        repository: repositoryFullName,
        description: nonEmptyString
      })
      .strict()
      .optional(),
    /**
     * Tools that extend the same ecosystem, in display order: a synchronized repository, or an
     * authored entry for a tool whose repository is not public yet.
     */
    ecosystem: z.array(z.union([repositoryFullName, ecosystemToolSchema])).default([]),
    /** Where the work is heading, in order. */
    roadmap: z.array(roadmapStepSchema).default([]),
    /** Links beyond the repository, such as a marketplace listing. */
    links: z.array(highlightLinkSchema).default([]),
    view: siteViewId,
    featured: z.boolean()
  })
  .strict();

export const FOCUS_LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;

/** The short, illustrative demo each focus-area pane plays. */
const focusDemoSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('robot'),
      file: z
        .string()
        .trim()
        .regex(/^[\w.-]+\.(robot|resource)$/, 'Expected a .robot file name'),
      source: nonEmptyString
    })
    .strict()
    .refine((demo) => /^\*\*\*\s*(Test Cases|Tasks)\s*\*\*\*/im.test(demo.source), {
      message: 'A robot demo needs a *** Test Cases *** or *** Tasks *** section',
      path: ['source']
    }),
  z
    .object({
      kind: z.literal('log'),
      command: nonEmptyString,
      lines: z
        .array(
          z
            .object({
              level: z.enum(FOCUS_LOG_LEVELS),
              message: nonEmptyString
            })
            .strict()
        )
        .min(2)
        .max(10)
    })
    .strict(),
  z
    .object({
      kind: z.literal('pipeline'),
      /** The branch the pipeline runs for, shown in the window title. */
      ref: nonEmptyString,
      stages: z
        .array(
          z
            .object({
              name: contentId,
              jobs: z.array(contentId).min(1).max(4)
            })
            .strict()
        )
        .min(2)
        .max(4)
    })
    .strict()
]);

const focusAreaSchema = z
  .object({
    id: contentId,
    title: nonEmptyString,
    tagline: nonEmptyString,
    description: nonEmptyString,
    demo: focusDemoSchema,
    technologies: z.array(nonEmptyString).min(1)
  })
  .strict();

const navigationItemSchema = z
  .object({
    label: nonEmptyString,
    href: z
      .string()
      .trim()
      .refine(
        (value) => value.startsWith('/') || URL.canParse(value),
        'Expected a root-relative path or absolute URL'
      )
  })
  .strict();

const siteViewSchema = z
  .object({
    id: siteViewId,
    label: nonEmptyString,
    description: nonEmptyString,
    home: z.string().trim().regex(localPathPattern, 'Expected a root-relative path'),
    navigation: z.array(navigationItemSchema).min(1)
  })
  .strict()
  .superRefine((view, context) => {
    if (!view.navigation.some((item) => item.href === view.home)) {
      context.addIssue({
        code: 'custom',
        path: ['navigation'],
        message: `The ${view.id} view navigation must link to its home "${view.home}"`
      });
    }
  });

export const siteConfigSchema = z
  .object({
    site: z
      .object({
        title: nonEmptyString,
        description: nonEmptyString,
        language: nonEmptyString,
        site_url: z.url()
      })
      .strict(),
    identity: identitySchema,
    profile: z
      .object({
        academic_focus: nonEmptyString,
        thesis_focus: nonEmptyString,
        homepage_headline: nonEmptyString,
        homepage_intro: nonEmptyString,
        identity_line: nonEmptyString,
        short_bio: nonEmptyString,
        long_bio: z.array(nonEmptyString).min(1),
        professional_summary: nonEmptyString,
        research_headline: nonEmptyString,
        research_intro: nonEmptyString,
        research_summary: nonEmptyString
      })
      .strict(),
    experience: z.array(experienceItemSchema).min(1),
    focus_areas: z.array(focusAreaSchema).min(1).max(4),
    education: z.array(educationItemSchema).min(1),
    skills: z.array(skillGroupSchema).min(1),
    highlights: z.array(highlightSchema).min(1),
    languages: z.array(languageSchema).min(1),
    interests: z.array(nonEmptyString).min(1),
    views: z
      .object({
        default: siteViewId,
        items: z.array(siteViewSchema).length(SITE_VIEW_IDS.length)
      })
      .strict(),
    github: z
      .object({
        accounts: z.array(githubAccountSchema).min(1),
        repositories: z
          .object({
            visibility: z.enum(['public', 'all']),
            include_forks: z.boolean(),
            include_archived: z.boolean(),
            archived_default_visible: z.boolean(),
            exclude: z.array(repositoryFullName),
            featured: z.array(repositoryFullName),
            overrides: z.record(repositoryFullName, repositoryOverrideSchema)
          })
          .strict()
      })
      .strict(),
    blog: z
      .object({
        categories: z.array(blogCategorySchema).min(1)
      })
      .strict(),
    cv: z
      .object({
        repository: repositoryFullName,
        branch: nonEmptyString,
        themes: z
          .object({
            light: cvThemeDocumentSchema,
            dark: cvThemeDocumentSchema
          })
          .strict()
      })
      .strict(),
    social: z
      .object({
        github: emptyOrUrl,
        linkedin: emptyOrUrl,
        email: emptyOrEmail
      })
      .strict(),
    media: z
      .object({
        profile: configuredImageSchema,
        hero: configuredImageSchema.extend({
          enabled: z.boolean()
        }),
        default_project: configuredImageSchema,
        default_blog_cover: configuredImageSchema,
        social_preview: configuredImageSchema
      })
      .strict(),
    theme: z
      .object({
        default_scheme: z.enum(['light', 'dark', 'system']),
        allow_user_preference: z.boolean(),
        density: z.enum(['compact', 'comfortable']),
        radius: z.enum(['subtle', 'moderate']),
        motion: z.enum(['none', 'subtle'])
      })
      .strict(),
    contact: z
      .object({
        availability: optionalPublicValue,
        public_email: emptyOrEmail,
        show_location: z.boolean()
      })
      .strict(),
    current_interests: z.array(nonEmptyString).min(1)
  })
  .strict()
  .superRefine((config, context) => {
    const assertUnique = (values: string[], path: (string | number)[], label: string): void => {
      const seen = new Set<string>();
      values.forEach((value, index) => {
        const normalized = value.toLocaleLowerCase();
        if (seen.has(normalized)) {
          context.addIssue({
            code: 'custom',
            path: [...path, index],
            message: `${label} must be unique`
          });
        }
        seen.add(normalized);
      });
    };

    assertUnique(
      config.github.accounts.map((account) => account.login),
      ['github', 'accounts'],
      'GitHub account logins'
    );
    if (!config.github.accounts.some((account) => account.enabled)) {
      context.addIssue({
        code: 'custom',
        path: ['github', 'accounts'],
        message: 'At least one GitHub account must be enabled'
      });
    }
    assertUnique(
      config.github.repositories.featured,
      ['github', 'repositories', 'featured'],
      'Featured repositories'
    );
    assertUnique(
      config.github.repositories.exclude,
      ['github', 'repositories', 'exclude'],
      'Excluded repositories'
    );
    assertUnique(
      config.blog.categories.map((category) => category.id),
      ['blog', 'categories'],
      'Blog category ids'
    );
    assertUnique(
      config.views.items.map((view) => view.id),
      ['views', 'items'],
      'View ids'
    );
    config.views.items.forEach((view, index) => {
      assertUnique(
        view.navigation.map((item) => item.href),
        ['views', 'items', index, 'navigation'],
        'Navigation destinations'
      );
    });
    assertUnique(
      config.views.items.flatMap((view) =>
        view.navigation.filter((item) => item.href.startsWith('/')).map((item) => item.href)
      ),
      ['views', 'items'],
      'Navigation destinations across views'
    );
    const defaultView = config.views.items.find((view) => view.id === config.views.default);
    if (defaultView?.home !== '/') {
      context.addIssue({
        code: 'custom',
        path: ['views', 'default'],
        message: 'The default view must exist and use "/" as its home'
      });
    }
    assertUnique(
      config.experience.map((item) => item.id),
      ['experience'],
      'Experience ids'
    );
    assertUnique(
      config.focus_areas.map((area) => area.id),
      ['focus_areas'],
      'Focus area ids'
    );
    assertUnique(
      config.education.map((item) => item.id),
      ['education'],
      'Education ids'
    );
    assertUnique(
      config.skills.map((group) => group.id),
      ['skills'],
      'Skill group ids'
    );
    assertUnique(
      config.highlights.map((highlight) => highlight.id),
      ['highlights'],
      'Highlight ids'
    );
    assertUnique(
      config.languages.map((language) => language.name),
      ['languages'],
      'Language names'
    );
    assertUnique(config.interests, ['interests'], 'Interests');

    const configuredAccounts = new Set(
      config.github.accounts.map((account) => account.login.toLocaleLowerCase())
    );
    for (const fullName of Object.keys(config.github.repositories.overrides)) {
      const owner = fullName.split('/', 1)[0]?.toLocaleLowerCase();
      if (!owner || !configuredAccounts.has(owner)) {
        context.addIssue({
          code: 'custom',
          path: ['github', 'repositories', 'overrides', fullName],
          message: `Repository override owner "${owner ?? ''}" is not a configured GitHub account`
        });
      }
    }
  });

export type SiteConfig = z.infer<typeof siteConfigSchema>;
export type GitHubAccountConfig = SiteConfig['github']['accounts'][number];
export type RepositoryConfig = SiteConfig['github']['repositories'];
export type RepositoryOverride = RepositoryConfig['overrides'][string];
export type FocusArea = SiteConfig['focus_areas'][number];
export type FocusDemo = FocusArea['demo'];
export type Highlight = SiteConfig['highlights'][number];
export type EcosystemEntry = Highlight['ecosystem'][number];
export type EcosystemTool = Exclude<EcosystemEntry, string>;
export type Experience = SiteConfig['experience'][number];
export type ExperienceImprovement = Experience['improvements'][number];
