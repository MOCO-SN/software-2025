import React from 'react';
import { getCategoryOptions } from '../lib/appService';

export default function AppFormFields({
  idPrefix,
  values,
  onChange,
  developerPlaceholder = 'Developer name',
  useUrlInputTypes = true,
}) {
  const categories = getCategoryOptions(values.category);
  const urlType = useUrlInputTypes ? 'url' : 'text';

  const setField = (key) => (e) => {
    onChange({ ...values, [key]: e.target.value });
  };

  return (
    <>
      <div className="form-group">
        <label htmlFor={`${idPrefix}AppName`}>
          <i className="fas fa-mobile-alt" /> App Name *
        </label>
        <input
          type="text"
          id={`${idPrefix}AppName`}
          placeholder="Enter app name"
          value={values.name}
          onChange={setField('name')}
          required
        />
      </div>

      <div className="form-group">
        <label htmlFor={`${idPrefix}AppDesc`}>
          <i className="fas fa-align-left" /> Description *
        </label>
        <textarea
          id={`${idPrefix}AppDesc`}
          rows="3"
          placeholder="Brief description of your app"
          value={values.description}
          onChange={setField('description')}
          required
        />
      </div>

      <div className="form-row">
        <div className="form-group">
          <label htmlFor={`${idPrefix}AppIcon`}>
            <i className="fas fa-image" /> Icon URL *
          </label>
          <input
            type={urlType}
            id={`${idPrefix}AppIcon`}
            placeholder="https://example.com/icon.png"
            value={values.iconUrl}
            onChange={setField('iconUrl')}
            required
          />
        </div>
        <div className="form-group">
          <label htmlFor={`${idPrefix}AppApk`}>
            <i className="fas fa-file-archive" /> APK URL *
          </label>
          <input
            type={urlType}
            id={`${idPrefix}AppApk`}
            placeholder="https://example.com/app.apk"
            value={values.apkUrl}
            onChange={setField('apkUrl')}
            required
          />
        </div>
      </div>

      <div className="form-row">
        <div className="form-group">
          <label htmlFor={`${idPrefix}AppCategory`}>
            <i className="fas fa-tag" /> Category
          </label>
          <select
            id={`${idPrefix}AppCategory`}
            value={values.category}
            onChange={setField('category')}
          >
            <option value="">Select category</option>
            {categories.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="form-group">
          <label htmlFor={`${idPrefix}AppDeveloper`}>
            <i className="fas fa-user" /> Developer
          </label>
          <input
            type="text"
            id={`${idPrefix}AppDeveloper`}
            placeholder={developerPlaceholder}
            value={values.developer}
            onChange={setField('developer')}
          />
        </div>
      </div>

      <div className="form-row">
        <div className="form-group">
          <label htmlFor={`${idPrefix}AppVersion`}>
            <i className="fas fa-code-branch" /> Version
          </label>
          <input
            type="text"
            id={`${idPrefix}AppVersion`}
            placeholder="1.0.0"
            value={values.version}
            onChange={setField('version')}
          />
        </div>
        <div className="form-group">
          <label htmlFor={`${idPrefix}AppSize`}>
            <i className="fas fa-weight-hanging" /> Size
          </label>
          <input
            type="text"
            id={`${idPrefix}AppSize`}
            placeholder="e.g. 25 MB"
            value={values.size}
            onChange={setField('size')}
          />
        </div>
      </div>
    </>
  );
}
