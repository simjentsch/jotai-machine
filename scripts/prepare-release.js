import { DIST_DIR, PACKAGE_DIR, VERSION } from './constants.js'
import { copyFileSync, readFileSync, writeFileSync } from 'fs'
import { resolve } from 'path'

function updatePackage() {
  const packageJson = JSON.parse(
    readFileSync(resolve(PACKAGE_DIR, 'package.json'), 'utf-8')
  )
  packageJson.version = VERSION.replace('v', '')

  // Fields that only make sense in the repository. The published package is
  // packed from `dist`, so `files` (which points at `dist`) would match
  // nothing there and silently ship an empty tarball.
  delete packageJson.files
  delete packageJson.scripts
  delete packageJson.devDependencies

  // Paths in the root package.json are relative to the repo (`./dist/...`),
  // but inside the published package they are relative to `dist` itself.
  const output = JSON.stringify(packageJson, null, 2).replaceAll(
    './dist/',
    './'
  )

  console.log('writing package with version ' + VERSION)
  writeFileSync(resolve(DIST_DIR, 'package.json'), output + '\n')
}

function copyFile(name) {
  copyFileSync(resolve(PACKAGE_DIR, name), resolve(DIST_DIR, name))
}

updatePackage()
copyFile('README.md')
copyFile('LICENSE')
